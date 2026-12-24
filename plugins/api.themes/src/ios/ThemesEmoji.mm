#import "Themes.h"

#import <CoreFoundation/CoreFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <CoreText/CoreText.h>
#import <objc/message.h>
#import <objc/runtime.h>
#import <stdlib.h>

#import "Logger.h"

NS_ASSUME_NONNULL_BEGIN

static NSString *const kEmojiAssetPrefix = @"emoji-";
static NSString *const kEmojiAssetSuffix = @".png";
static const CGFloat kEmojiCanvasSize = 128.0;

static IMP VTHImageNamedOriginal;
static IMP VTHPathForResourceOriginal;
static _Thread_local BOOL gVTHAssetOverridesDisabled = NO;

void VTHSetAssetOverridesDisabled(BOOL disabled) {
    gVTHAssetOverridesDisabled = disabled;
}

BOOL VTHAssetOverridesDisabled(void) {
    return gVTHAssetOverridesDisabled;
}

@interface VTHEmojiApplier ()
- (BOOL)hasSelection;
- (NSUInteger)generation;
- (nullable NSString *)overridePathForEmojiText:(NSString *)text;
- (nullable UIImage *)imageForEmojiText:(NSString *)text;
- (nullable NSData *)pngDataForEmojiText:(NSString *)text size:(CGFloat)size;
@end

static NSString *_Nullable VTHEmojiCodepoints(NSString *assetName) {
    if (![assetName hasPrefix:kEmojiAssetPrefix] || ![assetName hasSuffix:kEmojiAssetSuffix]) return nil;
    NSUInteger prefixLen = kEmojiAssetPrefix.length;
    NSUInteger suffixLen = kEmojiAssetSuffix.length;
    if (assetName.length <= prefixLen + suffixLen) return nil;
    NSString *codepoints = [assetName substringWithRange:NSMakeRange(prefixLen,
        assetName.length - prefixLen - suffixLen)];
    static NSRegularExpression *regex;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        regex = [NSRegularExpression regularExpressionWithPattern:@"[0-9a-f]+(-[0-9a-f]+)*" options:0 error:nil];
    });
    NSTextCheckingResult *match = [regex firstMatchInString:codepoints options:0 range:NSMakeRange(0, codepoints.length)];
    if (!match || match.range.length != codepoints.length || codepoints.length == 0) return nil;
    return codepoints;
}

static NSString *_Nullable VTHEmojiCodepointsForText(NSString *text) {
    if (text.length == 0) return nil;
    if ([text rangeOfString:@"\uFFFC"].location != NSNotFound) return nil;

    NSMutableArray<NSString *> *parts = [NSMutableArray array];
    NSUInteger length = text.length;
    unichar *characters = (unichar *)malloc(sizeof(unichar) * length);
    if (!characters) return nil;
    [text getCharacters:characters range:NSMakeRange(0, length)];

    for (NSUInteger i = 0; i < length; i++) {
        uint32_t code = characters[i];
        if (CFStringIsSurrogateHighCharacter((UniChar)code) && i + 1 < length
            && CFStringIsSurrogateLowCharacter(characters[i + 1])) {
            code = (uint32_t)CFStringGetLongCharacterForSurrogatePair((UniChar)code, characters[i + 1]);
            i++;
        }
        [parts addObject:[NSString stringWithFormat:@"%x", code]];
    }
    free(characters);
    return parts.count ? [parts componentsJoinedByString:@"-"] : nil;
}

static NSString *_Nullable VTHEmojiText(NSString *codepoints) {
    NSMutableData *data = [NSMutableData data];
    for (NSString *hex in [codepoints componentsSeparatedByString:@"-"]) {
        unsigned int value = 0;
        NSScanner *scanner = [NSScanner scannerWithString:hex];
        if (![scanner scanHexInt:&value] || value > 0x10FFFF) return nil;
        uint32_t code = (uint32_t)value;
        [data appendBytes:&code length:sizeof(code)];
    }
    return [[NSString alloc] initWithData:data encoding:NSUTF32LittleEndianStringEncoding];
}

static NSArray<NSString *> *VTHEmojiImageNames(NSString *codepoints) {
    NSArray<NSString *> *parts = [codepoints componentsSeparatedByString:@"-"];

    NSMutableArray<NSString *> *variants = [NSMutableArray array];
    void (^addVariant)(NSArray<NSString *> *) = ^(NSArray<NSString *> *components) {
        NSString *joined = [components componentsJoinedByString:@"-"];
        if (joined.length && ![variants containsObject:joined]) [variants addObject:joined];
    };

    addVariant(parts);

    NSMutableArray<NSString *> *noVariation = [NSMutableArray array];
    for (NSString *part in parts)
        if (![part isEqualToString:@"fe0f"]) [noVariation addObject:part];
    addVariant(noVariation);

    NSMutableArray<NSString *> *noTone = [NSMutableArray array];
    for (NSString *part in parts) {
        unsigned int value = 0;
        NSScanner *scanner = [NSScanner scannerWithString:part];
        if (![scanner scanHexInt:&value] || value < 0x1F3FB || value > 0x1F3FF)
            [noTone addObject:part];
    }
    addVariant(noTone);

    NSMutableArray<NSString *> *noToneNoVariation = [NSMutableArray array];
    for (NSString *part in noTone)
        if (![part isEqualToString:@"fe0f"]) [noToneNoVariation addObject:part];
    addVariant(noToneNoVariation);

    NSMutableArray<NSString *> *names = [NSMutableArray array];
    for (NSString *variant in variants) {
        NSString *name = [NSString stringWithFormat:@"%@%@%@", kEmojiAssetPrefix, variant, kEmojiAssetSuffix];
        if (![names containsObject:name]) [names addObject:name];
    }
    return names;
}

static NSString *_Nullable VTHEmojiRegisterFont(NSString *path) {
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
        CFErrorRef error = NULL;
        CTFontManagerRegisterGraphicsFont(font, &error);
        if (error) CFRelease(error);
    }
    CGFontRelease(font);
    CGDataProviderRelease(provider);
    return postScript;
}

static NSString *VTHEmojiNormalizeAssetName(NSString *name) {
    NSRange scale = [name rangeOfString:@"@" options:NSBackwardsSearch];
    if (scale.location != NSNotFound) name = [name substringToIndex:scale.location];
    return name;
}

static BOOL VTHStringMayContainNonASCII(NSString *text) {
    if (text.length == 0) return NO;
    for (NSUInteger i = 0; i < text.length; i++)
        if ([text characterAtIndex:i] > 0x7F) return YES;
    return NO;
}

static id _Nullable VTHIvar(id object, const char *name) {
    if (!object) return nil;
    Ivar ivar = class_getInstanceVariable([object class], name);
    return ivar ? object_getIvar(object, ivar) : nil;
}

static UIFont *_Nullable VTHFontForView(id view) {
    if ([view respondsToSelector:@selector(font)])
        return ((UIFont *(*)(id, SEL))objc_msgSend)(view, @selector(font));
    return nil;
}

static UIColor *_Nullable VTHColorForView(id view) {
    if ([view respondsToSelector:@selector(textColor)])
        return ((UIColor *(*)(id, SEL))objc_msgSend)(view, @selector(textColor));
    return nil;
}

static NSAttributedString *VTHPlainAttributedString(NSString *text, UIFont *_Nullable font,
                                                    UIColor *_Nullable color) {
    NSMutableDictionary<NSAttributedStringKey, id> *attributes = [NSMutableDictionary dictionary];
    if (font) attributes[NSFontAttributeName] = font;
    if (color) attributes[NSForegroundColorAttributeName] = color;
    return [[NSAttributedString alloc] initWithString:text ?: @"" attributes:attributes];
}

@interface VTHRunDelegateInfo : NSObject
@property (nonatomic) CGFloat width;
@property (nonatomic) CGFloat ascent;
@property (nonatomic) CGFloat descent;
- (CTRunDelegateRef)createRunDelegate CF_RETURNS_RETAINED;
@end

@implementation VTHRunDelegateInfo

static void VTHRunDelegateDealloc(void *ref) {
    VTHRunDelegateInfo *info = (__bridge_transfer VTHRunDelegateInfo *)ref;
    (void)info;
}

static CGFloat VTHRunDelegateAscent(void *ref) {
    return ((__bridge VTHRunDelegateInfo *)ref).ascent;
}

static CGFloat VTHRunDelegateDescent(void *ref) {
    return ((__bridge VTHRunDelegateInfo *)ref).descent;
}

static CGFloat VTHRunDelegateWidth(void *ref) {
    return ((__bridge VTHRunDelegateInfo *)ref).width;
}

- (CTRunDelegateRef)createRunDelegate CF_RETURNS_RETAINED {
    CTRunDelegateCallbacks callbacks;
    callbacks.version = kCTRunDelegateCurrentVersion;
    callbacks.dealloc = VTHRunDelegateDealloc;
    callbacks.getAscent = VTHRunDelegateAscent;
    callbacks.getDescent = VTHRunDelegateDescent;
    callbacks.getWidth = VTHRunDelegateWidth;
    VTHRunDelegateInfo *retained = [[VTHRunDelegateInfo alloc] init];
    retained.width = self.width;
    retained.ascent = self.ascent;
    retained.descent = self.descent;
    return CTRunDelegateCreate(&callbacks, (__bridge_retained void *)retained);
}

@end

static Class _Nullable VTHYYLabelClass(void) {
    return objc_getClass("YYLabel");
}

static BOOL VTHIsYYLabel(id view) {
    Class cls = VTHYYLabelClass();
    return cls && [view isKindOfClass:cls];
}

static NSAttributedString *VTHEmojiAttachmentString(UIImage *image, UIFont *_Nullable font) {
    NSTextAttachment *attachment = [[NSTextAttachment alloc] init];
    attachment.image = image;

    CGFloat size = font ? font.pointSize : 16.0;
    if (size <= 0) size = 16.0;

    CGSize imageSize = image.size;
    CGFloat width = size;
    CGFloat height = size;
    if (imageSize.width > 0 && imageSize.height > 0) {
        CGFloat ratio = imageSize.width / imageSize.height;
        if (ratio > 1.0) height = size / ratio;
        else if (ratio < 1.0) width = size * ratio;
    }

    attachment.bounds = CGRectMake(0, font ? font.descender : 0, width, height);
    return [NSAttributedString attributedStringWithAttachment:attachment];
}

static NSAttributedString *_Nullable VTHYYEmojiAttachmentString(UIImage *image, UIFont *_Nullable font) {
    Class attachmentClass = NSClassFromString(@"YYTextAttachment");
    if (!attachmentClass) return nil;

    CGFloat size = font ? font.pointSize : 16.0;
    if (size <= 0) size = 16.0;
    UIFont *metricsFont = font ?: [UIFont systemFontOfSize:size];

    CGSize imageSize = image.size;
    CGFloat width = size;
    CGFloat height = size;
    if (imageSize.width > 0 && imageSize.height > 0) {
        CGFloat ratio = imageSize.width / imageSize.height;
        if (ratio > 1.0) height = size / ratio;
        else if (ratio < 1.0) width = size * ratio;
    }

    id attachment = [[attachmentClass alloc] init];
    ((void (*)(id, SEL, id))objc_msgSend)(attachment, @selector(setContent:), image);
    ((void (*)(id, SEL, NSInteger))objc_msgSend)(attachment, @selector(setContentMode:),
                                                  (NSInteger)UIViewContentModeScaleAspectFit);

    VTHRunDelegateInfo *info = [[VTHRunDelegateInfo alloc] init];
    info.width = width;
    CGFloat fontHeight = metricsFont.ascender - metricsFont.descender;
    CGFloat yOffset = metricsFont.ascender - fontHeight * 0.5;
    info.ascent = height * 0.5 + yOffset;
    info.descent = height - info.ascent;
    if (info.descent < 0) {
        info.descent = 0;
        info.ascent = height;
    }

    NSMutableDictionary<NSAttributedStringKey, id> *attributes = [NSMutableDictionary dictionary];
    attributes[@"YYTextAttachment"] = attachment;
    CTRunDelegateRef runDelegate = [info createRunDelegate];
    if (runDelegate) {
        attributes[(__bridge NSString *)kCTRunDelegateAttributeName] = (__bridge id)runDelegate;
        CFRelease(runDelegate);
    }
    return [[NSAttributedString alloc] initWithString:@"\uFFFC" attributes:attributes];
}

static NSAttributedString *VTHEmojiTransformOptions(NSAttributedString *text,
                                                    UIFont *_Nullable fallbackFont,
                                                    BOOL requireAll,
                                                    BOOL allowWhitespace,
                                                    BOOL useYYAttachment) {
    if (text.length == 0 || !VTHStringMayContainNonASCII(text.string)) return text;

    VTHEmojiApplier *applier = [VTHEmojiApplier sharedApplier];
    if (![applier hasSelection]) return text;

    NSMutableAttributedString *result = [[NSMutableAttributedString alloc] init];
    __block BOOL replaced = NO;
    __block BOOL allReplaced = YES;

    [text.string enumerateSubstringsInRange:NSMakeRange(0, text.string.length)
                                    options:NSStringEnumerationByComposedCharacterSequences
                                 usingBlock:^(NSString *_Nullable substring, NSRange substringRange,
                                              NSRange enclosingRange, BOOL *stop) {
        if (substring.length == 0) return;

        // Existing attachments (eg. custom emoji) use U+FFFC as their token; preserve them as-is.
        if ([substring rangeOfString:@"\uFFFC"].location != NSNotFound) {
            [result appendAttributedString:[text attributedSubstringFromRange:substringRange]];
            return;
        }

        UIImage *image = [applier imageForEmojiText:substring];
        if (!image) {
            BOOL whitespace = allowWhitespace
                && [substring rangeOfCharacterFromSet:
                    [NSCharacterSet whitespaceAndNewlineCharacterSet].invertedSet].location == NSNotFound;
            if (!whitespace) allReplaced = NO;
            [result appendAttributedString:[text attributedSubstringFromRange:substringRange]];
            return;
        }

        replaced = YES;
        UIFont *font = [text attribute:NSFontAttributeName atIndex:substringRange.location effectiveRange:NULL]
                    ?: fallbackFont;
        NSAttributedString *attachmentString = useYYAttachment
            ? VTHYYEmojiAttachmentString(image, font)
            : nil;
        if (!attachmentString) attachmentString = VTHEmojiAttachmentString(image, font);
        NSMutableAttributedString *attachment = [attachmentString mutableCopy];
        NSDictionary<NSAttributedStringKey, id> *attributes =
            [text attributesAtIndex:substringRange.location effectiveRange:NULL];
        if (attributes.count) [attachment addAttributes:attributes range:NSMakeRange(0, attachment.length)];
        [result appendAttributedString:attachment];
    }];

    if (!replaced) return text;
    if (requireAll && !allReplaced) return text;
    return result;
}

static NSAttributedString *VTHEmojiTransform(NSAttributedString *text, UIFont *_Nullable fallbackFont,
                                             BOOL requireAll, BOOL useYYAttachment) {
    return VTHEmojiTransformOptions(text, fallbackFont, requireAll, NO, useYYAttachment);
}

static NSAttributedString *_Nullable VTHGetAttributedText(id view) {
    SEL selector = @selector(attributedText);
    if (![view respondsToSelector:selector]) return nil;
    return ((NSAttributedString *(*)(id, SEL))objc_msgSend)(view, selector);
}

static NSString *_Nullable VTHGetText(id view) {
    SEL selector = @selector(text);
    if (![view respondsToSelector:selector]) return nil;
    return ((NSString *(*)(id, SEL))objc_msgSend)(view, selector);
}

static void VTHSetAttributedText(id view, NSAttributedString *text) {
    SEL selector = @selector(setAttributedText:);
    if ([view respondsToSelector:selector])
        ((void (*)(id, SEL, id))objc_msgSend)(view, selector, text);
}

static void VTHSetText(id view, NSString *text) {
    SEL selector = @selector(setText:);
    if ([view respondsToSelector:selector])
        ((void (*)(id, SEL, id))objc_msgSend)(view, selector, text);
}

#pragma mark - Text view hooks

static IMP VTHUILabelSetAttributedOriginal;
static IMP VTHUILabelSetTextOriginal;
static IMP VTHDCDLabelSetAttributedOriginal;
static IMP VTHDCDLabelSetTextOriginal;
static IMP VTHYYLabelSetAttributedOriginal;
static IMP VTHYYLabelSetTextOriginal;
static IMP VTHUITextViewSetAttributedOriginal;
static IMP VTHStandardEmojiLayoutOriginal;
static IMP VTHImageManagerGetEmojiOriginal;
static IMP VTHTextStorageAddLayoutOriginal;

static const void *VTHOriginalAttributedKey = &VTHOriginalAttributedKey;
static const void *VTHLastAttributedKey = &VTHLastAttributedKey;
static const void *VTHOriginalTextKey = &VTHOriginalTextKey;
static const void *VTHGenerationKey = &VTHGenerationKey;

typedef void (*VTHSetObjectIMP)(id, SEL, id _Nullable);


static void VTHHandleSetAttributedText(id self, NSAttributedString *_Nullable text, IMP original,
                                       BOOL requireAll) {
    if (!original) return;
    SEL selector = @selector(setAttributedText:);

    if (![[VTHEmojiApplier sharedApplier] hasSelection]) {
        objc_setAssociatedObject(self, VTHOriginalAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(self, VTHLastAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(self, VTHOriginalTextKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        ((VTHSetObjectIMP)original)(self, selector, text);
        return;
    }

    if (!text) {
        objc_setAssociatedObject(self, VTHOriginalAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(self, VTHLastAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(self, VTHOriginalTextKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        ((VTHSetObjectIMP)original)(self, selector, nil);
        return;
    }

    NSAttributedString *last = objc_getAssociatedObject(self, VTHLastAttributedKey);
    if (last && [text isEqualToAttributedString:last]) {
        ((void (*)(id, SEL, id))original)(self, selector, text);
        return;
    }

    objc_setAssociatedObject(self, VTHOriginalAttributedKey, text, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    objc_setAssociatedObject(self, VTHOriginalTextKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);

    NSAttributedString *result = VTHEmojiTransform(text, VTHFontForView(self), requireAll, VTHIsYYLabel(self));
    if (result != text) {
        objc_setAssociatedObject(self, VTHLastAttributedKey, result, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    } else {
       objc_setAssociatedObject(self, VTHLastAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    }
    ((void (*)(id, SEL, id))original)(self, selector, result);
}

static void VTHHandleSetText(id self, NSString *_Nullable text, IMP originalSetText,
                             IMP originalSetAttributedText, BOOL requireAll) {
    if (![[VTHEmojiApplier sharedApplier] hasSelection]) {
        objc_setAssociatedObject(self, VTHOriginalAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(self, VTHLastAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(self, VTHOriginalTextKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        if (originalSetText) ((VTHSetObjectIMP)originalSetText)(self, @selector(setText:), text);
        return;
    }

    if (!text) {
        objc_setAssociatedObject(self, VTHOriginalAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(self, VTHLastAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(self, VTHOriginalTextKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        if (originalSetText) ((VTHSetObjectIMP)originalSetText)(self, @selector(setText:), nil);
        return;
    }

    objc_setAssociatedObject(self, VTHOriginalTextKey, text, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    objc_setAssociatedObject(self, VTHOriginalAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    objc_setAssociatedObject(self, VTHLastAttributedKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);

    UIFont *font = VTHFontForView(self);
    NSAttributedString *plain = VTHPlainAttributedString(text, font, VTHColorForView(self));
    NSAttributedString *result = VTHEmojiTransform(plain, font, requireAll, VTHIsYYLabel(self));

    if (result == plain || !originalSetAttributedText) {
        if (originalSetText) ((void (*)(id, SEL, id))originalSetText)(self, @selector(setText:), text);
        return;
    }

    objc_setAssociatedObject(self, VTHLastAttributedKey, result, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    ((void (*)(id, SEL, id))originalSetAttributedText)(self, @selector(setAttributedText:), result);
}

static void VTHInstallSetterHooks(void) {
    Class labelClass = [UILabel class];
    Method method = class_getInstanceMethod(labelClass, @selector(setAttributedText:));
    if (method && !VTHUILabelSetAttributedOriginal) {
        VTHUILabelSetAttributedOriginal = method_getImplementation(method);
        method_setImplementation(method, imp_implementationWithBlock(^(id self, NSAttributedString *text) {
            VTHHandleSetAttributedText(self, text, VTHUILabelSetAttributedOriginal, YES);
        }));
    }

    method = class_getInstanceMethod(labelClass, @selector(setText:));
    if (method && !VTHUILabelSetTextOriginal) {
        VTHUILabelSetTextOriginal = method_getImplementation(method);
        method_setImplementation(method, imp_implementationWithBlock(^(id self, NSString *text) {
            VTHHandleSetText(self, text, VTHUILabelSetTextOriginal,
                             VTHUILabelSetAttributedOriginal, YES);
        }));
    }

    Class dcdLabelClass = NSClassFromString(@"DCDLabel");
    if (dcdLabelClass && dcdLabelClass != labelClass) {
        method = class_getInstanceMethod(dcdLabelClass, @selector(setAttributedText:));
        if (method && !VTHDCDLabelSetAttributedOriginal) {
            VTHDCDLabelSetAttributedOriginal = method_getImplementation(method);
            method_setImplementation(method, imp_implementationWithBlock(^(id self, NSAttributedString *text) {
                VTHHandleSetAttributedText(self, text, VTHDCDLabelSetAttributedOriginal, NO);
            }));
        }

        method = class_getInstanceMethod(dcdLabelClass, @selector(setText:));
        if (method && !VTHDCDLabelSetTextOriginal) {
            VTHDCDLabelSetTextOriginal = method_getImplementation(method);
            method_setImplementation(method, imp_implementationWithBlock(^(id self, NSString *text) {
                VTHHandleSetText(self, text, VTHDCDLabelSetTextOriginal,
                                 VTHDCDLabelSetAttributedOriginal, NO);
            }));
        }
    }

    Class yyLabelClass = VTHYYLabelClass();
    if (yyLabelClass) {
        method = class_getInstanceMethod(yyLabelClass, @selector(setAttributedText:));
        if (method && !VTHYYLabelSetAttributedOriginal) {
            VTHYYLabelSetAttributedOriginal = method_getImplementation(method);
            method_setImplementation(method, imp_implementationWithBlock(^(id self, NSAttributedString *text) {
                VTHHandleSetAttributedText(self, text, VTHYYLabelSetAttributedOriginal, NO);
            }));
        }

        method = class_getInstanceMethod(yyLabelClass, @selector(setText:));
        if (method && !VTHYYLabelSetTextOriginal) {
            VTHYYLabelSetTextOriginal = method_getImplementation(method);
            method_setImplementation(method, imp_implementationWithBlock(^(id self, NSString *text) {
                VTHHandleSetText(self, text, VTHYYLabelSetTextOriginal,
                                 VTHYYLabelSetAttributedOriginal, NO);
            }));
        }
    }

    method = class_getInstanceMethod([UITextView class], @selector(setAttributedText:));
    if (method && !VTHUITextViewSetAttributedOriginal) {
        VTHUITextViewSetAttributedOriginal = method_getImplementation(method);
        method_setImplementation(method, imp_implementationWithBlock(^(id self, NSAttributedString *text) {
            VTHHandleSetAttributedText(self, text, VTHUITextViewSetAttributedOriginal, NO);
        }));
    }

    Class emojiViewClass = NSClassFromString(@"_TtC16DiscordBaseSwift27StandardEmojiAttachmentView");
    if (!emojiViewClass) emojiViewClass = NSClassFromString(@"DiscordBaseSwift.StandardEmojiAttachmentView");
    if (emojiViewClass && !VTHStandardEmojiLayoutOriginal) {
        method = class_getInstanceMethod(emojiViewClass, @selector(layoutSubviews));
        if (method) {
            VTHStandardEmojiLayoutOriginal = method_getImplementation(method);
            method_setImplementation(method, imp_implementationWithBlock(^(id self) {
                ((void (*)(id, SEL))VTHStandardEmojiLayoutOriginal)(self, @selector(layoutSubviews));
                if (!VTHUILabelSetAttributedOriginal) return;

                id label = VTHIvar(self, "label");
                id model = VTHIvar(self, "model");
                NSAttributedString *source = VTHIvar(model, "emojiString");
                if (![label isKindOfClass:[UILabel class]] || source.length == 0) return;

                VTHEmojiApplier *applier = [VTHEmojiApplier sharedApplier];
                NSAttributedString *current = ((UILabel *)label).attributedText;
                NSAttributedString *last = objc_getAssociatedObject(label, VTHLastAttributedKey);
                NSNumber *appliedGeneration = objc_getAssociatedObject(label, VTHGenerationKey);
                BOOL currentMatches = last ? [current isEqualToAttributedString:last]
                                           : [current isEqualToAttributedString:source];
                if (appliedGeneration.unsignedIntegerValue == applier.generation && currentMatches) return;

                objc_setAssociatedObject(label, VTHLastAttributedKey, nil,
                                         OBJC_ASSOCIATION_RETAIN_NONATOMIC);
                VTHHandleSetAttributedText(label, source, VTHUILabelSetAttributedOriginal, NO);
                objc_setAssociatedObject(label, VTHGenerationKey, @(applier.generation),
                                         OBJC_ASSOCIATION_RETAIN_NONATOMIC);
            }));
        }
    }
}

typedef void (*VTHGetEmojiBase64IMP)(id, SEL, NSString *, NSNumber *, id, id);

static void VTHInstallTextStorageHook(void) {
    if (VTHTextStorageAddLayoutOriginal) return;

    SEL selector = @selector(addLayoutManager:);
    Method method = class_getInstanceMethod([NSTextStorage class], selector);
    if (!method) return;

    VTHTextStorageAddLayoutOriginal = method_getImplementation(method);
    method_setImplementation(method, imp_implementationWithBlock(
        ^(NSTextStorage *self, NSLayoutManager *layoutManager) {
            if (self.length && [[VTHEmojiApplier sharedApplier] hasSelection]) {
                NSAttributedString *transformed = VTHEmojiTransformOptions(self, nil, YES, YES, NO);
                if (transformed != self) [self setAttributedString:transformed];
            }
            ((void (*)(id, SEL, NSLayoutManager *))VTHTextStorageAddLayoutOriginal)(
                self, selector, layoutManager);
        }));
}

static void VTHInstallImageManagerHook(void) {
    if (VTHImageManagerGetEmojiOriginal) return;

    Class managerClass = NSClassFromString(@"DCDImageManager");
    if (!managerClass) return;

    SEL selector = NSSelectorFromString(@"getEmojiBase64:size:resolve:reject:");
    Method method = class_getInstanceMethod(managerClass, selector);
    if (!method) return;

    VTHImageManagerGetEmojiOriginal = method_getImplementation(method);
    method_setImplementation(method, imp_implementationWithBlock(
        ^(id self, NSString *emoji, NSNumber *size, id resolve, id reject) {
            VTHEmojiApplier *applier = [VTHEmojiApplier sharedApplier];
            if ([applier hasSelection] && [emoji isKindOfClass:[NSString class]]) {
                CGFloat pointSize = [size respondsToSelector:@selector(floatValue)]
                                  ? (CGFloat)[size floatValue] * 2.0 : 0;
                NSData *png = [applier pngDataForEmojiText:emoji size:pointSize];
                if (png) {
                    void (^resolveBlock)(id) = (void (^)(id))resolve;
                    if (resolveBlock) {
                        resolveBlock([png base64EncodedStringWithOptions:0]);
                        return;
                    }
                }
            }

            if (VTHImageManagerGetEmojiOriginal) {
                ((VTHGetEmojiBase64IMP)VTHImageManagerGetEmojiOriginal)(
                    self, selector, emoji, size, resolve, reject);
            }
        }));
}

static void VTHReapplyEmojiInView(UIView *view) {
    if ([view isKindOfClass:[UILabel class]]) {
        id label = view;
        NSAttributedString *originalAttributed = objc_getAssociatedObject(view, VTHOriginalAttributedKey);
        NSString *originalText = objc_getAssociatedObject(view, VTHOriginalTextKey);

        if (originalAttributed) {
            VTHSetAttributedText(label, originalAttributed);
        } else if (originalText) {
            VTHSetText(label, originalText);
        } else {
            NSAttributedString *current = VTHGetAttributedText(label);
            if (current.length && VTHStringMayContainNonASCII(current.string)) {
                VTHSetAttributedText(label, current);
            } else {
                NSString *text = VTHGetText(label);
                if (text.length && VTHStringMayContainNonASCII(text)) VTHSetText(label, text);
            }
        }
    } else if (VTHYYLabelClass() && [view isKindOfClass:VTHYYLabelClass()]) {
        id label = view;
        NSAttributedString *originalAttributed = objc_getAssociatedObject(view, VTHOriginalAttributedKey);
        NSString *originalText = objc_getAssociatedObject(view, VTHOriginalTextKey);

        if (originalAttributed) {
            VTHSetAttributedText(label, originalAttributed);
        } else if (originalText) {
            VTHSetText(label, originalText);
        } else {
            NSAttributedString *current = VTHGetAttributedText(label);
            if (current.length && VTHStringMayContainNonASCII(current.string)) {
                VTHSetAttributedText(label, current);
            } else {
                NSString *text = VTHGetText(label);
                if (text.length && VTHStringMayContainNonASCII(text)) VTHSetText(label, text);
            }
        }
    } else if ([view isKindOfClass:[UITextView class]]) {
        id textView = view;
        NSAttributedString *originalAttributed = objc_getAssociatedObject(view, VTHOriginalAttributedKey);
        if (originalAttributed) {
            VTHSetAttributedText(textView, originalAttributed);
        } else {
            NSAttributedString *current = VTHGetAttributedText(textView);
            if (current.length && VTHStringMayContainNonASCII(current.string))
                VTHSetAttributedText(textView, current);
        }
    }

    for (UIView *subview in view.subviews) VTHReapplyEmojiInView(subview);
}

static void VTHReapplyEmojiViews(void) {
    if (![NSThread isMainThread]) {
        dispatch_async(dispatch_get_main_queue(), ^{ VTHReapplyEmojiViews(); });
        return;
    }

    UIApplication *application = [UIApplication sharedApplication];
    if (!application) return;

    for (UIScene *scene in application.connectedScenes) {
        if (![scene isKindOfClass:[UIWindowScene class]]) continue;
        for (UIWindow *window in ((UIWindowScene *)scene).windows) VTHReapplyEmojiInView(window);
    }
}

static BOOL VTHEmojiIsSystemBundle(NSBundle *bundle) {
    NSString *path = bundle.bundlePath;
    return [path hasPrefix:@"/System/"] || [path hasPrefix:@"/usr/libexec/"];
}

static UIImage *_Nullable VTHEmojiImageAtPath(NSString *path, UIImage *_Nullable originalImage) {
    UIImage *image = [UIImage imageWithContentsOfFile:path];
    CGImageRef cgImage = image.CGImage;
    if (!image || !cgImage) return image;

    CGFloat pixelWidth = (CGFloat)CGImageGetWidth(cgImage);
    CGFloat pixelHeight = (CGFloat)CGImageGetHeight(cgImage);
    CGFloat scale = 0;
    if (originalImage.size.width > 0 && originalImage.size.height > 0) {
        scale = MAX(pixelWidth / originalImage.size.width, pixelHeight / originalImage.size.height);
    } else {
        scale = [UIScreen mainScreen].scale;
    }
    if (!(scale > 0) || !isfinite(scale)) scale = 1.0;
    return [UIImage imageWithCGImage:cgImage scale:scale orientation:image.imageOrientation];
}

static void VTHEmojiInstallHooks(void) {
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        Method imageNamed = class_getClassMethod([UIImage class], @selector(imageNamed:));
        if (imageNamed) {
            IMP original = method_getImplementation(imageNamed);
            VTHImageNamedOriginal = original;
            IMP replacement = imp_implementationWithBlock(^UIImage *(id self, NSString *name) {
                NSString *path = [[VTHEmojiApplier sharedApplier] overridePathForAsset:name];
                if (path) {
                    UIImage *originalImage = ((UIImage * (*)(id, SEL, NSString *))original)(
                        self, @selector(imageNamed:), name);
                    UIImage *image = VTHEmojiImageAtPath(path, originalImage);
                    if (image) return image;
                    if (originalImage) return originalImage;
                }
                return ((UIImage * (*)(id, SEL, NSString *))original)(self, @selector(imageNamed:), name);
            });
            method_setImplementation(imageNamed, replacement);
        }

        Method pathForResource = class_getInstanceMethod([NSBundle class], @selector(pathForResource:ofType:));
        if (pathForResource) {
            IMP original = method_getImplementation(pathForResource);
            VTHPathForResourceOriginal = original;
            IMP replacement = imp_implementationWithBlock(^NSString *(NSBundle *self, NSString *name, NSString *type) {
                if (VTHEmojiIsSystemBundle(self)) {
                    return ((NSString * (*)(id, SEL, NSString *, NSString *))original)(
                        self, @selector(pathForResource:ofType:), name, type);
                }
                NSString *asset = type.length ? [name stringByAppendingPathExtension:type] : name;
                NSString *path = [[VTHEmojiApplier sharedApplier] overridePathForAsset:asset];
                if (path) return path;
                return ((NSString * (*)(id, SEL, NSString *, NSString *))original)(self, @selector(pathForResource:ofType:), name, type);
            });
            method_setImplementation(pathForResource, replacement);
        }

        VTHInstallSetterHooks();
        VTHInstallImageManagerHook();
        VTHInstallTextStorageHook();
    });
}

static BOOL VTHFontCoversEmojiText(UIFont *font, NSString *text) {
    CTFontRef ctFont = (__bridge CTFontRef)font;
    if (!ctFont || text.length == 0) return NO;
    CFCharacterSetRef charset = CTFontCopyCharacterSet(ctFont);
    if (!charset) return NO;

    BOOL covered = YES;
    NSUInteger length = text.length;
    unichar *characters = (unichar *)malloc(sizeof(unichar) * length);
    if (!characters) {
        CFRelease(charset);
        return NO;
    }
    [text getCharacters:characters range:NSMakeRange(0, length)];

    for (NSUInteger i = 0; i < length; i++) {
        uint32_t code = characters[i];
        if (CFStringIsSurrogateHighCharacter((UniChar)code) && i + 1 < length
            && CFStringIsSurrogateLowCharacter(characters[i + 1])) {
            code = (uint32_t)CFStringGetLongCharacterForSurrogatePair((UniChar)code, characters[i + 1]);
            i++;
        }
        if (code == 0xFE0E || code == 0xFE0F || code == 0x200D) continue;
        if (!CFCharacterSetIsLongCharacterMember(charset, code)) {
            covered = NO;
            break;
        }
    }

    free(characters);
    CFRelease(charset);
    return covered;
}

NSString *_Nullable VTHDiscordEmojiPathForAsset(NSString *assetName, NSString *cacheDir) {
    if (assetName.length == 0 || cacheDir.length == 0) return nil;

    NSString *candidate = VTHEmojiNormalizeAssetName(assetName);
    if (![candidate hasSuffix:kEmojiAssetSuffix])
        candidate = [candidate stringByAppendingPathExtension:@"png"];
    NSString *codepoints = VTHEmojiCodepoints(candidate);
    if (!codepoints) return nil;

    NSString *cacheFile = [cacheDir stringByAppendingPathComponent:candidate];
    if ([[NSFileManager defaultManager] fileExistsAtPath:cacheFile]) return cacheFile;

    NSString *name = [candidate stringByDeletingPathExtension];
    NSString *resourcePath = nil;
    UIImage *image = nil;
    VTHSetAssetOverridesDisabled(YES);
    if (VTHPathForResourceOriginal) {
        NSString *path = ((NSString * (*)(id, SEL, NSString *, NSString *))VTHPathForResourceOriginal)(
            [NSBundle mainBundle], @selector(pathForResource:ofType:), name, @"png");
        if (path.length && [[NSFileManager defaultManager] fileExistsAtPath:path]) resourcePath = path;
    }
    if (!resourcePath) {
        if (VTHImageNamedOriginal) {
            image = ((UIImage * (*)(id, SEL, NSString *))VTHImageNamedOriginal)(
                [UIImage class], @selector(imageNamed:), name);
        } else {
            image = [UIImage imageNamed:name];
        }
    }
    VTHSetAssetOverridesDisabled(NO);
    if (resourcePath) return resourcePath;

    NSData *png = image ? UIImagePNGRepresentation(image) : nil;
    // cursed stuff but it fixes previews being themed
    if (!png) {
        NSString *text = VTHEmojiText(codepoints);
        UIFont *font = [UIFont fontWithName:@"AppleColorEmoji" size:kEmojiCanvasSize]
                    ?: [UIFont systemFontOfSize:kEmojiCanvasSize];
        if (text.length == 0 || !font || !VTHFontCoversEmojiText(font, text)) return nil;

        CGSize canvas = CGSizeMake(kEmojiCanvasSize, kEmojiCanvasSize);
        UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
        format.opaque = NO;
        UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:canvas format:format];
        image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) {
            NSDictionary *attributes = @{ NSFontAttributeName: font };
            CGSize textSize = [text sizeWithAttributes:attributes];
            if (textSize.width <= 0 || textSize.height <= 0) return;
            CGFloat scale = MIN(1.0, canvas.width / textSize.width);
            scale = MIN(scale, canvas.height / textSize.height);

            CGContextRef cg = context.CGContext;
            CGContextTranslateCTM(cg, canvas.width / 2.0, canvas.height / 2.0);
            CGContextScaleCTM(cg, scale, scale);
            [text drawAtPoint:CGPointMake(-textSize.width / 2.0, -textSize.height / 2.0)
               withAttributes:attributes];
        }];
        png = image ? UIImagePNGRepresentation(image) : nil;
    }
    if (!png) return nil;

    NSError *error = nil;
    if (![[NSFileManager defaultManager] createDirectoryAtPath:cacheDir
                                  withIntermediateDirectories:YES
                                                   attributes:nil
                                                        error:&error]) {
        ValencedLog(@"Themes: failed to create emoji preview cache %@", cacheDir);
        return nil;
    }
    NSString *temp = [cacheDir stringByAppendingPathComponent:
        [NSString stringWithFormat:@".emoji-%@.tmp", NSUUID.UUID.UUIDString]];
    if (![png writeToFile:temp atomically:YES]) return nil;
    if (![[NSFileManager defaultManager] moveItemAtPath:temp toPath:cacheFile error:nil]) {
        [[NSFileManager defaultManager] removeItemAtPath:temp error:nil];
        return nil;
    }
    return cacheFile;
}

@implementation VTHEmojiApplier {
    VTHEmojiSelection *_selection;
    NSString *_customCacheDirectory;
    NSMutableDictionary<NSString *, NSString *> *_cache;
    NSMutableDictionary<NSString *, NSString *> *_textCache;
    NSMutableDictionary<NSString *, UIImage *> *_imageCache;
    NSMutableSet<NSString *> *_logged;
    NSUInteger _generation;
}

+ (instancetype)sharedApplier {
    static VTHEmojiApplier *applier;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        applier = [[VTHEmojiApplier alloc] init];
        VTHEmojiInstallHooks();
    });
    return applier;
}

- (instancetype)init {
    if ((self = [super init])) {
        _cache = [NSMutableDictionary dictionary];
        _textCache = [NSMutableDictionary dictionary];
        _imageCache = [NSMutableDictionary dictionary];
        _logged = [NSMutableSet set];
    }
    return self;
}

- (instancetype)initWithCacheDirectory:(NSString *)cacheDirectory {
    if ((self = [self init])) {
        _customCacheDirectory = [cacheDirectory copy];
    }
    return self;
}

- (void)apply:(nullable VTHEmojiSelection *)selection {
    @synchronized(self) {
        _selection = selection;
        _generation++;
        [_cache removeAllObjects];
        [_textCache removeAllObjects];
        [_imageCache removeAllObjects];
        [_logged removeAllObjects];
    }

    if (self == [VTHEmojiApplier sharedApplier]) {
        if (selection) {
            ValencedLog(@"Themes: applied emoji pack images=%@ font=%@",
                        selection.images ?: @"(none)", selection.font ?: @"(none)");

            if (selection.images.length || selection.font.length) {
                NSString *keep = [[self cacheDirectory] lastPathComponent];
                NSString *root = [[self cacheDirectory] stringByDeletingLastPathComponent];
                NSFileManager *fm = [NSFileManager defaultManager];
                for (NSString *name in [fm contentsOfDirectoryAtPath:root error:nil])
                    if (![name isEqualToString:keep])
                        [fm removeItemAtPath:[root stringByAppendingPathComponent:name] error:nil];
            }
        } else {
            ValencedLog(@"Themes: cleared emoji pack");
        }

        VTHInstallSetterHooks();
        VTHInstallImageManagerHook();
        VTHInstallTextStorageHook();
        VTHReapplyEmojiViews();
    }
}

- (BOOL)hasSelection {
    @synchronized(self) { return _selection != nil; }
}

- (NSUInteger)generation {
    @synchronized(self) { return _generation; }
}

- (NSString *)cacheDirectory {
    if (_customCacheDirectory.length) return _customCacheDirectory;

    VTHEmojiSelection *selection = _selection;
    NSMutableString *key = [NSMutableString stringWithFormat:@"%@|%@|%@|%@",
        selection.plugin, selection.group, selection.pack, selection.font ?: @""];
    if (selection.font.length && ![selection.font isEqualToString:VTHSystemEmojiFont]) {
        NSDictionary *attributes = [[NSFileManager defaultManager] attributesOfItemAtPath:selection.font error:nil];
        [key appendFormat:@"|%@", attributes[NSFileModificationDate]];
    }
    NSString *cacheRoot = [[[VTHStateStore sharedStore] storageDir]
        stringByAppendingPathComponent:@"emoji-cache"];
    return [cacheRoot stringByAppendingPathComponent:
        [NSString stringWithFormat:@"%lx", (unsigned long)key.hash]];
}

- (nullable UIFont *)emojiFont {
    NSString *font = _selection.font;
    if (!font) return nil;
    if ([font isEqualToString:VTHSystemEmojiFont]) {
        return [UIFont fontWithName:@"AppleColorEmoji" size:128.0];
    }
    static NSMutableDictionary<NSString *, NSString *> *fontCache;
    static NSObject *fontCacheLock;
    static dispatch_once_t cacheOnce;
    dispatch_once(&cacheOnce, ^{
        fontCache = [NSMutableDictionary dictionary];
        fontCacheLock = [NSObject new];
    });
    NSString *postScript = nil;
    @synchronized(fontCacheLock) {
        postScript = fontCache[font];
        if (!postScript) {
            postScript = VTHEmojiRegisterFont(font);
            fontCache[font] = postScript ?: @"";
        }
    }
    if (postScript.length == 0) {
        ValencedLog(@"Themes: missing emoji font %@", font);
        return nil;
    }
    return [UIFont fontWithName:postScript size:128.0];
}

- (nullable NSString *)drawnEmojiForCodepoints:(NSString *)codepoints {
    if (!_selection.font) return nil;

    NSString *cacheDir = [self cacheDirectory];
    NSString *file = [cacheDir stringByAppendingPathComponent:
        [NSString stringWithFormat:@"emoji-%@.png", codepoints]];
    if ([[NSFileManager defaultManager] fileExistsAtPath:file]) return file;

    UIFont *font = [self emojiFont];
    NSString *text = VTHEmojiText(codepoints);
    if (!font || text.length == 0) return nil;
    if (!VTHFontCoversEmojiText(font, text)) return nil;

    CGSize canvas = CGSizeMake(kEmojiCanvasSize, kEmojiCanvasSize);
    UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
    format.opaque = NO;
    UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:canvas format:format];
    UIImage *image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) {
        NSDictionary *attributes = @{ NSFontAttributeName: font };
        CGSize textSize = [text sizeWithAttributes:attributes];
        if (textSize.width <= 0 || textSize.height <= 0) return;
        CGFloat scale = MIN(1.0, canvas.width / textSize.width);
        scale = MIN(scale, canvas.height / textSize.height);

        CGContextRef cg = context.CGContext;
        CGContextTranslateCTM(cg, canvas.width / 2.0, canvas.height / 2.0);
        CGContextScaleCTM(cg, scale, scale);
        [text drawAtPoint:CGPointMake(-textSize.width / 2.0, -textSize.height / 2.0)
           withAttributes:attributes];
    }];
    NSData *png = UIImagePNGRepresentation(image);
    if (!png) return nil;

    [[NSFileManager defaultManager] createDirectoryAtPath:cacheDir
                              withIntermediateDirectories:YES attributes:nil error:nil];
    NSString *temp = [cacheDir stringByAppendingPathComponent:
        [NSString stringWithFormat:@".emoji-%@.tmp", NSUUID.UUID.UUIDString]];
    if (![png writeToFile:temp atomically:YES]) return nil;
    if (![[NSFileManager defaultManager] moveItemAtPath:temp toPath:file error:nil]) {
        [[NSFileManager defaultManager] removeItemAtPath:temp error:nil];
        return nil;
    }
    return file;
}

- (nullable NSString *)overridePathForAsset:(NSString *)assetName {
    if (assetName.length == 0 || VTHAssetOverridesDisabled()) return nil;
    @synchronized(self) {
        VTHEmojiSelection *selection = _selection;
        if (!selection) return nil;

        NSString *cached = _cache[assetName];
        if (cached) return cached.length == 0 ? nil : cached;

        NSString *resolved = nil;

        NSString *candidate = VTHEmojiNormalizeAssetName(assetName);
        if (![candidate hasSuffix:@".png"]) candidate = [candidate stringByAppendingPathExtension:@"png"];
        NSString *codepoints = VTHEmojiCodepoints(candidate);
        if (!codepoints) {
            _cache[assetName] = @"";
            return nil;
        }

        if (selection.images) {
            for (NSString *name in VTHEmojiImageNames(codepoints)) {
                NSString *path = [selection.images stringByAppendingPathComponent:name];
                if ([[NSFileManager defaultManager] fileExistsAtPath:path]) {
                    resolved = path;
                    break;
                }
            }
        }
        if (!resolved) resolved = [self drawnEmojiForCodepoints:codepoints];

        _cache[assetName] = resolved ?: @"";
        return resolved;
    }
}

- (nullable NSString *)overridePathForEmojiText:(NSString *)text {
    if (VTHAssetOverridesDisabled()) return nil;
    NSString *codepoints = VTHEmojiCodepointsForText(text);
    if (!codepoints) return nil;

    @synchronized(self) {
        NSString *cached = _textCache[codepoints];
        if (cached) return cached.length == 0 ? nil : cached;

        VTHEmojiSelection *selection = _selection;
        if (!selection) {
            _textCache[codepoints] = @"";
            return nil;
        }

        NSString *resolved = nil;
        if (selection.images) {
            for (NSString *name in VTHEmojiImageNames(codepoints)) {
                NSString *path = [selection.images stringByAppendingPathComponent:name];
                if ([[NSFileManager defaultManager] fileExistsAtPath:path]) {
                    resolved = path;
                    break;
                }
            }
        }
        if (!resolved) resolved = [self drawnEmojiForCodepoints:codepoints];

        if (resolved && _logged.count < 20 && ![_logged containsObject:codepoints]) {
            [_logged addObject:codepoints];
            ValencedLog(@"Themes: emoji %@ -> %@", codepoints, resolved.lastPathComponent);
        }

        _textCache[codepoints] = resolved ?: @"";
        return resolved;
    }
}

- (nullable UIImage *)imageForEmojiText:(NSString *)text {
    NSString *path = [self overridePathForEmojiText:text];
    if (!path) return nil;

    @synchronized(self) {
        UIImage *image = _imageCache[path];
        if (!image) {
            image = [UIImage imageWithContentsOfFile:path];
            if (image) _imageCache[path] = image;
        }
        return image;
    }
}

- (nullable NSData *)pngDataForEmojiText:(NSString *)text size:(CGFloat)size {
    UIImage *image = [self imageForEmojiText:text];
    if (!image) return nil;
    if (size <= 0) return UIImagePNGRepresentation(image);

    UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
    format.opaque = NO;
    UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc]
        initWithSize:CGSizeMake(size, size) format:format];
    UIImage *rendered = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) {
        CGSize imageSize = image.size;
        if (imageSize.width <= 0 || imageSize.height <= 0) return;
        CGFloat scale = MIN(size / imageSize.width, size / imageSize.height);
        CGSize drawSize = CGSizeMake(imageSize.width * scale, imageSize.height * scale);
        [image drawInRect:CGRectMake((size - drawSize.width) / 2.0,
                                     (size - drawSize.height) / 2.0,
                                     drawSize.width, drawSize.height)];
    }];
    return UIImagePNGRepresentation(rendered);
}

@end

NS_ASSUME_NONNULL_END
