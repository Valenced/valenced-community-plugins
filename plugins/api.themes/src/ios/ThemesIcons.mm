#import "Themes.h"

#import <math.h>
#import <objc/runtime.h>

#import "Logger.h"

NS_ASSUME_NONNULL_BEGIN

static BOOL VTHIsSystemBundle(NSBundle *bundle) {
    NSString *path = bundle.bundlePath;
    return [path hasPrefix:@"/System/"] || [path hasPrefix:@"/usr/libexec/"];
}

static UIImage *_Nullable VTHIconImageAtPath(NSString *path, UIImage *_Nullable originalImage) {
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

static NSString *VTHNormalizeIconName(NSString *name) {
    static NSLocale *locale;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        locale = [NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];
    });

    NSString *candidate = name;
    if ([candidate rangeOfString:@"@" options:NSBackwardsSearch].location != NSNotFound &&
        candidate.pathExtension.length == 0) {
        candidate = [candidate substringToIndex:[candidate rangeOfString:@"@" options:NSBackwardsSearch].location];
    }
    if (candidate.pathExtension.length) candidate = [candidate stringByDeletingPathExtension];
    NSRange scale = [candidate rangeOfString:@"@" options:NSBackwardsSearch];
    if (scale.location != NSNotFound) candidate = [candidate substringToIndex:scale.location];

    NSString *lowercase = [candidate lowercaseStringWithLocale:locale];
    return [lowercase stringByReplacingOccurrencesOfString:@"-" withString:@"_"];
}

@implementation VTHIconApplier {
    NSDictionary<NSString *, NSString *> *_files;
}

+ (instancetype)sharedApplier {
    static VTHIconApplier *applier;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{ applier = [[VTHIconApplier alloc] init]; });
    return applier;
}

- (instancetype)init {
    if ((self = [super init])) {
        _files = @{};
    }
    return self;
}

- (nullable NSString *)overridePathForAsset:(NSString *)assetName {
    if (assetName.length == 0 || VTHAssetOverridesDisabled()) return nil;
    NSString *key = VTHNormalizeIconName(assetName);
    NSString *path;
    @synchronized(self) { path = _files[key]; }
    if (path.length == 0) return nil;
    return [[NSFileManager defaultManager] fileExistsAtPath:path] ? path : nil;
}

- (void)installHooks {
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        Class imageClass = [UIImage class];

        SEL imageNamedSel = @selector(imageNamed:);
        Method imageNamed = class_getClassMethod(imageClass, imageNamedSel);
        if (imageNamed) {
            IMP original = method_getImplementation(imageNamed);
            IMP replacement = imp_implementationWithBlock(^UIImage *(id self, NSString *name) {
                NSString *path = [[VTHIconApplier sharedApplier] overridePathForAsset:name];
                if (path) {
                    UIImage *originalImage = ((UIImage * (*)(id, SEL, NSString *))original)(
                        self, imageNamedSel, name);
                    if (originalImage) {
                        UIImage *image = VTHIconImageAtPath(path, originalImage);
                        if (image) return image;
                        return originalImage;
                    }
                    return nil;
                }
                return ((UIImage * (*)(id, SEL, NSString *))original)(self, imageNamedSel, name);
            });
            method_setImplementation(imageNamed, replacement);
        }

        SEL imageNamedLongSel = @selector(imageNamed:inBundle:compatibleWithTraitCollection:);
        Method imageNamedLong = class_getClassMethod(imageClass, imageNamedLongSel);
        if (imageNamedLong) {
            IMP original = method_getImplementation(imageNamedLong);
            IMP replacement = imp_implementationWithBlock(
                ^UIImage *(id self, NSString *name, NSBundle *bundle, UITraitCollection *traits) {
                    if (VTHIsSystemBundle(bundle)) {
                        return ((UIImage * (*)(id, SEL, NSString *, NSBundle *, UITraitCollection *))original)(
                            self, imageNamedLongSel, name, bundle, traits);
                    }
                    NSString *path = [[VTHIconApplier sharedApplier] overridePathForAsset:name];
                    if (path) {
                        UIImage *originalImage = ((UIImage * (*)(id, SEL, NSString *, NSBundle *, UITraitCollection *))original)(
                            self, imageNamedLongSel, name, bundle, traits);
                        if (originalImage) {
                            UIImage *image = VTHIconImageAtPath(path, originalImage);
                            if (image) return image;
                            return originalImage;
                        }
                        return nil;
                    }
                    return ((UIImage * (*)(id, SEL, NSString *, NSBundle *, UITraitCollection *))original)(
                        self, imageNamedLongSel, name, bundle, traits);
                });
            method_setImplementation(imageNamedLong, replacement);
        }

        SEL pathSel = @selector(pathForResource:ofType:);
        Method pathMethod = class_getInstanceMethod([NSBundle class], pathSel);
        if (pathMethod) {
            IMP original = method_getImplementation(pathMethod);
            IMP replacement = imp_implementationWithBlock(^NSString *(NSBundle *self, NSString *name, NSString *type) {
                if (VTHIsSystemBundle(self)) {
                    return ((NSString * (*)(id, SEL, NSString *, NSString *))original)(
                        self, pathSel, name, type);
                }
                NSString *asset = type.length ? [name stringByAppendingPathExtension:type] : name;
                NSString *path = [[VTHIconApplier sharedApplier] overridePathForAsset:asset];
                if (path) return path;
                return ((NSString * (*)(id, SEL, NSString *, NSString *))original)(
                    self, pathSel, name, type);
            });
            method_setImplementation(pathMethod, replacement);
        }
    });
}

- (void)apply:(nullable VTHIconsSelection *)selection {
    NSMutableDictionary<NSString *, NSString *> *files = [NSMutableDictionary dictionary];

    for (NSString *name in selection.icons) {
        NSString *path = selection.icons[name];
        if (name.length == 0 || path.length == 0) continue;
        files[VTHNormalizeIconName(name)] = path;
    }
    for (NSString *name in selection.drawables) {
        NSString *path = selection.drawables[name];
        if (name.length == 0 || path.length == 0) continue;
        files[VTHNormalizeIconName(name)] = path;
    }

    NSDictionary<NSString *, NSString *> *snapshot = [files copy];
    @synchronized(self) { _files = snapshot; }

    if (snapshot.count) {
        [self installHooks];
        ValencedLog(@"Themes: applied %lu icon resources", (unsigned long)snapshot.count);
    }
}

@end

NS_ASSUME_NONNULL_END
