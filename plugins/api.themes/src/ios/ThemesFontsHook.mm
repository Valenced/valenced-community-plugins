#import "Themes.h"

#import <CoreFoundation/CoreFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <CoreText/CoreText.h>
#import <math.h>
#import <objc/runtime.h>

#import "Logger.h"

NS_ASSUME_NONNULL_BEGIN

static const int VTHDefaultFontWeight = 400;
static NSString *const VTHSystemUiFont = @"system-ui";
static NSString *const VTHFontPreviewPrefix = @"valenced-themes-preview:";

@interface VTHResolvedFontVariant : NSObject
@property (nonatomic, strong, readonly) VTHFontVariant *variant;
@property (nonatomic, copy, readonly) NSString *postScript;
- (instancetype)initWithVariant:(VTHFontVariant *)variant postScript:(NSString *)postScript;
@end

@implementation VTHResolvedFontVariant
- (instancetype)initWithVariant:(VTHFontVariant *)variant postScript:(NSString *)postScript {
    if ((self = [super init])) {
        _variant = variant;
        _postScript = [postScript copy];
    }
    return self;
}
@end

@interface VTHFontApplier ()
@property (nonatomic, assign) IMP fontWithNameOriginal;
@property (nonatomic, assign) IMP fontWithDescriptorOriginal;
@end

static double VTHTraitFromWeight(int weight) {
    static const double css[] = {100, 200, 300, 400, 500, 600, 700, 800, 900};
    static const double traits[] = {-0.8, -0.6, -0.4, 0.0, 0.23, 0.3, 0.4, 0.56, 0.62};
    double value = weight < 100 ? 100 : (double)weight;
    if (value <= css[0]) return traits[0];
    for (NSUInteger i = 1; i < sizeof(css) / sizeof(css[0]); i++) {
        if (value <= css[i]) {
            double ratio = (value - css[i - 1]) / (css[i] - css[i - 1]);
            return traits[i - 1] + ratio * (traits[i] - traits[i - 1]);
        }
    }
    return traits[sizeof(traits) / sizeof(traits[0]) - 1];
}

static int VTHWeightFromTrait(double trait) {
    static const double css[] = {100, 200, 300, 400, 500, 600, 700, 800, 900};
    static const double traits[] = {-0.8, -0.6, -0.4, 0.0, 0.23, 0.3, 0.4, 0.56, 0.62};
    NSUInteger count = sizeof(traits) / sizeof(traits[0]);
    if (trait <= traits[0]) return (int)css[0];
    for (NSUInteger i = 1; i < count; i++) {
        if (trait <= traits[i]) {
            double ratio = (trait - traits[i - 1]) / (traits[i] - traits[i - 1]);
            return (int)llround(css[i - 1] + ratio * (css[i] - css[i - 1]));
        }
    }
    return (int)css[count - 1];
}

static NSString *_Nullable VTHRegisterFontFile(NSString *path) {
    if (path.length == 0 || ![[NSFileManager defaultManager] fileExistsAtPath:path]) return nil;

    NSData *data = [NSData dataWithContentsOfFile:path];
    if (!data) return nil;

    CGDataProviderRef provider = CGDataProviderCreateWithCFData((__bridge CFDataRef)data);
    if (!provider) return nil;
    CGFontRef font = CGFontCreateWithDataProvider(provider);
    if (!font) {
        CGDataProviderRelease(provider);
        return nil;
    }

    NSString *postScript = nil;
    CFStringRef ps = CGFontCopyPostScriptName(font);
    if (ps) {
        postScript = (__bridge_transfer NSString *)ps;

        CTFontRef existing = CTFontCreateWithName((__bridge CFStringRef)postScript, 0, NULL);
        if (existing) {
            CTFontManagerUnregisterGraphicsFont(font, NULL);
            CFRelease(existing);
        }

        CFErrorRef error = NULL;
        if (!CTFontManagerRegisterGraphicsFont(font, &error)) {
            ValencedLog(@"Themes: failed to register font %@", path);
            if (error) CFRelease(error);
        }
    }

    CGFontRelease(font);
    CGDataProviderRelease(provider);
    return postScript;
}

static NSArray<NSString *> *VTHSplitFontFamilies(NSString *name) {
    NSMutableArray<NSString *> *families = [NSMutableArray array];
    for (NSString *part in [name componentsSeparatedByString:@","]) {
        NSString *trimmed = [part stringByTrimmingCharactersInSet:
            [NSCharacterSet whitespaceAndNewlineCharacterSet]];
        if (trimmed.length) [families addObject:trimmed];
    }
    return families;
}

static NSArray<NSString *> *VTHItalicFamilies(NSArray<NSString *> *names,
                                              NSSet<NSString *> *defined,
                                              BOOL *mapped) {
    NSMutableArray<NSString *> *result = [NSMutableArray arrayWithCapacity:names.count];
    BOOL didMap = NO;
    for (NSString *name in names) {
        NSString *resolved = name;
        if (![defined containsObject:name] && [name hasSuffix:@"Italic"]) {
            NSString *base = [name substringToIndex:name.length - @"Italic".length];
            if (base.length && [defined containsObject:base]) {
                resolved = base;
                didMap = YES;
            }
        }
        [result addObject:resolved];
    }
    if (mapped) *mapped = didMap;
    return result;
}

static BOOL VTHResolvedVariantBetter(VTHResolvedFontVariant *candidate,
                                     VTHResolvedFontVariant *best,
                                     int weight,
                                     BOOL italic) {
    BOOL candidateSlant = candidate.variant.italic == italic;
    BOOL bestSlant = best.variant.italic == italic;
    if (candidateSlant != bestSlant) return candidateSlant;

    long candidateDistance = labs((long)candidate.variant.weight - (long)weight);
    long bestDistance = labs((long)best.variant.weight - (long)weight);
    if (candidateDistance != bestDistance) return candidateDistance < bestDistance;
    return candidate.variant.weight > best.variant.weight;
}

static VTHResolvedFontVariant *_Nullable VTHClosestVariant(NSArray<VTHResolvedFontVariant *> *variants,
                                                           int weight,
                                                           BOOL italic) {
    VTHResolvedFontVariant *best = nil;
    for (VTHResolvedFontVariant *candidate in variants) {
        if (!best || VTHResolvedVariantBetter(candidate, best, weight, italic)) best = candidate;
    }
    return best;
}

@implementation VTHFontApplier {
    NSMutableDictionary<NSString *, NSArray<VTHResolvedFontVariant *> *> *_families;
    NSMutableSet<NSString *> *_systemUiFamilies;
    NSMutableDictionary<NSString *, NSArray<VTHResolvedFontVariant *> *> *_previewFamilies;
    NSMutableSet<NSString *> *_previewSystemUiFamilies;
}

+ (instancetype)sharedApplier {
    static VTHFontApplier *applier;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{ applier = [[VTHFontApplier alloc] init]; });
    return applier;
}

- (instancetype)init {
    if ((self = [super init])) {
        _families = [NSMutableDictionary dictionary];
        _systemUiFamilies = [NSMutableSet set];
        _previewFamilies = [NSMutableDictionary dictionary];
        _previewSystemUiFamilies = [NSMutableSet set];
        [self installHooks];
    }
    return self;
}

- (NSDictionary<NSNumber *, NSNumber *> *)variationAttributesForAxes:(NSDictionary<NSString *, NSNumber *> *)axes {
    NSMutableDictionary<NSNumber *, NSNumber *> *variations = [NSMutableDictionary dictionary];
    for (NSString *tag in axes) {
        if (tag.length != 4) continue;
        BOOL validTag = YES;
        uint32_t code = 0;
        for (NSUInteger i = 0; i < 4; i++) {
            unichar c = [tag characterAtIndex:i];
            if (c < 0x20 || c > 0x7e || c == '\'') {
                validTag = NO;
                break;
            }
            code = (code << 8) | c;
        }
        if (!validTag) continue;

        NSNumber *number = axes[tag];
        if (![number isKindOfClass:[NSNumber class]]) continue;
        double value = number.doubleValue;
        if (!isfinite(value)) continue;
        variations[@(code)] = @(value);
    }
    return variations;
}

- (UIFontDescriptor *)descriptorForVariant:(VTHResolvedFontVariant *)resolved
                                    weight:(int)weight
                                    italic:(BOOL)italic
                                      size:(CGFloat)size {
    UIFontDescriptor *descriptor = [UIFontDescriptor fontDescriptorWithName:resolved.postScript size:size];
    NSMutableDictionary<NSString *, id> *attributes = [NSMutableDictionary dictionary];
    attributes[UIFontDescriptorTraitsAttribute] = @{
        UIFontWeightTrait: @(VTHTraitFromWeight(weight)),
        UIFontSlantTrait: @(italic ? 1.0 : 0.0),
    };

    NSDictionary<NSNumber *, NSNumber *> *variations = [self variationAttributesForAxes:resolved.variant.axes];
    if (variations.count) attributes[(__bridge NSString *)kCTFontVariationAttribute] = variations;

    return [descriptor fontDescriptorByAddingAttributes:attributes];
}

- (UIFont *)systemFontOfSize:(CGFloat)size weight:(int)weight italic:(BOOL)italic {
    UIFont *base = [UIFont systemFontOfSize:size weight:(UIFontWeight)VTHTraitFromWeight(weight)];
    if (!italic) return base;
    UIFontDescriptor *descriptor = base.fontDescriptor;
    UIFontDescriptorSymbolicTraits traits = descriptor.symbolicTraits | UIFontDescriptorTraitItalic;
    UIFontDescriptor *italicDescriptor = [descriptor fontDescriptorWithSymbolicTraits:traits];
    if (!italicDescriptor) return base;
    UIFont *result = ((UIFont * (*)(id, SEL, UIFontDescriptor *, CGFloat))self.fontWithDescriptorOriginal)(
        [UIFont class], @selector(fontWithDescriptor:size:), italicDescriptor, size);
    return result ?: base;
}

- (nullable UIFont *)fontForName:(NSString *)name
                          weight:(int)weight
                          italic:(BOOL)italic
                            size:(CGFloat)size {
    NSArray<NSString *> *rawNames = VTHSplitFontFamilies(name);
    if (rawNames.count == 0) return nil;

    BOOL preview = [name hasPrefix:VTHFontPreviewPrefix];
    NSDictionary<NSString *, NSArray<VTHResolvedFontVariant *> *> *families;
    NSSet<NSString *> *systemUiFamilies;
    @synchronized(self) {
        families = [(preview ? _previewFamilies : _families) copy];
        systemUiFamilies = [(preview ? _previewSystemUiFamilies : _systemUiFamilies) copy];
    }
    if (families.count == 0) return nil;

    BOOL italicMapped = NO;
    NSArray<NSString *> *names = VTHItalicFamilies(rawNames, [NSSet setWithArray:families.allKeys], &italicMapped);
    if (!families[names.firstObject]) return nil;

    BOOL slanted = italic || italicMapped;
    NSMutableArray<UIFontDescriptor *> *customDescriptors = [NSMutableArray array];
    BOOL sawSystemUi = NO;

    for (NSString *family in names) {
        if ([family isEqualToString:VTHSystemUiFont] || [systemUiFamilies containsObject:family]) {
            sawSystemUi = YES;
            break;
        }

        NSArray<VTHResolvedFontVariant *> *variants = families[family];
        if (variants) {
            VTHResolvedFontVariant *closest = VTHClosestVariant(variants, weight, slanted);
            if (closest) {
                [customDescriptors addObject:[self descriptorForVariant:closest
                                                                  weight:weight
                                                                  italic:slanted
                                                                    size:size]];
            }
            continue;
        }

        // Names not provided by the pack keep the stock font as a fallback.
        UIFont *stock = ((UIFont * (*)(id, SEL, NSString *, CGFloat))self.fontWithNameOriginal)(
            [UIFont class], @selector(fontWithName:size:), family, size);
        if (stock) [customDescriptors addObject:stock.fontDescriptor];
    }

    if (customDescriptors.count == 0)
        return sawSystemUi ? [self systemFontOfSize:size weight:weight italic:slanted] : nil;

    UIFontDescriptor *primary = customDescriptors.firstObject;
    NSMutableArray<UIFontDescriptor *> *cascade = [NSMutableArray array];
    for (UIFontDescriptor *descriptor in [customDescriptors subarrayWithRange:NSMakeRange(1, customDescriptors.count - 1)])
        [cascade addObject:descriptor];
    if (sawSystemUi) {
        UIFont *system = [UIFont systemFontOfSize:size weight:(UIFontWeight)VTHTraitFromWeight(weight)];
        if (system.fontDescriptor) [cascade addObject:system.fontDescriptor];
    }
    if (cascade.count)
        primary = [primary fontDescriptorByAddingAttributes:@{ UIFontDescriptorCascadeListAttribute: cascade }];

    return ((UIFont * (*)(id, SEL, UIFontDescriptor *, CGFloat))self.fontWithDescriptorOriginal)(
        [UIFont class], @selector(fontWithDescriptor:size:), primary, size);
}

- (NSArray<VTHResolvedFontVariant *> *)resolveVariants:(NSArray<VTHFontVariant *> *)variants family:(NSString *)family {
    NSMutableArray<VTHResolvedFontVariant *> *entries = [NSMutableArray array];
    NSMutableSet<NSString *> *seenStyles = [NSMutableSet set];
    for (VTHFontVariant *variant in variants) {
        NSString *styleKey = [NSString stringWithFormat:@"%d|%d", variant.weight, variant.italic ? 1 : 0];
        if ([seenStyles containsObject:styleKey]) continue;
        [seenStyles addObject:styleKey];

        NSString *postScript = VTHRegisterFontFile(variant.path);
        if (!postScript) {
            ValencedLog(@"Themes: font file missing for %@: %@", family, variant.path);
            continue;
        }
        [entries addObject:[[VTHResolvedFontVariant alloc] initWithVariant:variant postScript:postScript]];
    }
    return entries;
}

- (void)apply:(nullable VTHFontsSelection *)selection {
    @synchronized(self) {
        [_families removeAllObjects];
        [_systemUiFamilies removeAllObjects];
        if (!selection) return;

        for (NSString *family in selection.sources) {
            VTHFontSource *source = selection.sources[family];
            if (source.variants.count == 0) continue;

            BOOL systemUi = NO;
            for (VTHFontVariant *variant in source.variants) {
                if ([variant.path isEqualToString:VTHSystemUiFont]) {
                    systemUi = YES;
                    break;
                }
            }
            if (systemUi) {
                _families[family] = @[];
                [_systemUiFamilies addObject:family];
                continue;
            }

            _families[family] = [self resolveVariants:source.variants family:family];
        }
        ValencedLog(@"Themes: applied %lu font families", (unsigned long)_families.count);
    }
}

- (void)registerPreviewFamily:(NSString *)name variants:(NSArray<VTHFontVariant *> *)variants {
    @synchronized(self) {
        [_previewFamilies removeObjectForKey:name];
        [_previewSystemUiFamilies removeObject:name];
        if (variants.count == 0) return;

        BOOL systemUi = NO;
        for (VTHFontVariant *variant in variants) {
            if ([variant.path isEqualToString:VTHSystemUiFont]) {
                systemUi = YES;
                break;
            }
        }
        if (systemUi) {
            _previewFamilies[name] = @[];
            [_previewSystemUiFamilies addObject:name];
            return;
        }
        _previewFamilies[name] = [self resolveVariants:variants family:name];
    }
}

- (void)clearPreviews {
    @synchronized(self) {
        [_previewFamilies removeAllObjects];
        [_previewSystemUiFamilies removeAllObjects];
    }
}

- (void)installHooks {
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        [self installHooksOnce];
    });
}

- (void)installHooksOnce {
    Class cls = [UIFont class];

    SEL nameSel = @selector(fontWithName:size:);
    Method nameMethod = class_getClassMethod(cls, nameSel);
    IMP nameOriginal = method_getImplementation(nameMethod);
    self.fontWithNameOriginal = nameOriginal;
    IMP nameReplacement = imp_implementationWithBlock(^UIFont *(id self, NSString *name, CGFloat size) {
        VTHFontApplier *applier = [VTHFontApplier sharedApplier];
        UIFont *font = [applier fontForName:name weight:VTHDefaultFontWeight italic:NO size:size];
        if (font) return font;
        return ((UIFont * (*)(id, SEL, NSString *, CGFloat))nameOriginal)(self, nameSel, name, size);
    });
    method_setImplementation(nameMethod, nameReplacement);

    SEL descSel = @selector(fontWithDescriptor:size:);
    Method descMethod = class_getClassMethod(cls, descSel);
    IMP descOriginal = method_getImplementation(descMethod);
    self.fontWithDescriptorOriginal = descOriginal;
    IMP descReplacement = imp_implementationWithBlock(^UIFont *(id self, UIFontDescriptor *descriptor, CGFloat size) {
        int weight = VTHDefaultFontWeight;
        BOOL italic = NO;
        NSDictionary *traits = descriptor.fontAttributes[UIFontDescriptorTraitsAttribute];
        NSNumber *weightValue = traits[UIFontWeightTrait];
        if ([weightValue isKindOfClass:[NSNumber class]]) weight = VTHWeightFromTrait(weightValue.doubleValue);
        NSNumber *slant = traits[UIFontSlantTrait];
        if ([slant isKindOfClass:[NSNumber class]]) italic = slant.doubleValue > 0;

        UIFontDescriptorSymbolicTraits symbolic = descriptor.symbolicTraits;
        if (symbolic & UIFontDescriptorTraitItalic) italic = YES;
        if (![weightValue isKindOfClass:[NSNumber class]] && (symbolic & UIFontDescriptorTraitBold)) weight = 700;

        NSString *name = nil;
        id nameValue = descriptor.fontAttributes[UIFontDescriptorNameAttribute];
        if ([nameValue isKindOfClass:[NSString class]]) name = nameValue;
        if (name.length == 0) {
            id familyValue = descriptor.fontAttributes[UIFontDescriptorFamilyAttribute];
            if ([familyValue isKindOfClass:[NSString class]]) name = familyValue;
        }
        if (name.length == 0) name = descriptor.postscriptName;

        VTHFontApplier *applier = [VTHFontApplier sharedApplier];
        UIFont *font = name.length ? [applier fontForName:name weight:weight italic:italic size:size] : nil;
        if (font) return font;
        return ((UIFont * (*)(id, SEL, UIFontDescriptor *, CGFloat))descOriginal)(self, descSel, descriptor, size);
    });
    method_setImplementation(descMethod, descReplacement);

    SEL systemSel = @selector(systemFontOfSize:);
    Method systemMethod = class_getClassMethod(cls, systemSel);
    IMP systemOriginal = method_getImplementation(systemMethod);
    IMP systemReplacement = imp_implementationWithBlock(^UIFont *(id self, CGFloat size) {
        VTHFontApplier *applier = [VTHFontApplier sharedApplier];
        UIFont *font = [applier fontForName:@"systemFont" weight:VTHDefaultFontWeight italic:NO size:size];
        if (font) return font;
        return ((UIFont * (*)(id, SEL, CGFloat))systemOriginal)(self, systemSel, size);
    });
    method_setImplementation(systemMethod, systemReplacement);

    SEL preferredSel = @selector(preferredFontForTextStyle:);
    Method preferredMethod = class_getClassMethod(cls, preferredSel);
    IMP preferredOriginal = method_getImplementation(preferredMethod);
    IMP preferredReplacement = imp_implementationWithBlock(^UIFont *(id self, UIFontTextStyle style) {
        VTHFontApplier *applier = [VTHFontApplier sharedApplier];
        UIFont *font = [applier fontForName:@"systemFont" weight:VTHDefaultFontWeight italic:NO size:[UIFont systemFontSize]];
        if (font) return font;
        return ((UIFont * (*)(id, SEL, UIFontTextStyle))preferredOriginal)(self, preferredSel, style);
    });
    method_setImplementation(preferredMethod, preferredReplacement);
}

@end

NS_ASSUME_NONNULL_END
