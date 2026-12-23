#import "Themes.h"

#import <Foundation/Foundation.h>

#import "Bridge.h"
#import "Logger.h"
#import "Plugin.h"

NS_ASSUME_NONNULL_BEGIN

static NSString *const VTHFontPreviewPrefix = @"valenced-themes-preview:";
static NSString *const VTHBackgroundsDir = @"backgrounds";
static NSString *const VTHEmojiPreviewDir = @"emoji-preview";

static NSArray<NSString *> *VTHThemeMethodNames(void) {
    return @[
        @"valenced.themes.getState",
        @"valenced.themes.setColors",
        @"valenced.themes.setFonts",
        @"valenced.themes.setIcons",
        @"valenced.themes.setEmoji",
        @"valenced.themes.setBackground",
        @"valenced.themes.importBackground",
        @"valenced.themes.previewFont",
        @"valenced.themes.previewEmoji",
    ];
}

static NSDictionary *_Nullable bridgeDict(NSDictionary *json, NSString *key) {
    id value = json[key];
    return [value isKindOfClass:[NSDictionary class]] ? value : nil;
}

static NSDictionary *VTHParseJSONArgument(id jsonArg, NSString *method) {
    if (![jsonArg isKindOfClass:[NSString class]]) {
        ValencedLog(@"Themes: %@ expects string or null", method);
        [NSException raise:NSInvalidArgumentException format:@"Invalid argument"];
    }

    NSData *data = [(NSString *)jsonArg dataUsingEncoding:NSUTF8StringEncoding];
    NSError *error = nil;
    id parsed = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:&error] : nil;
    if (![parsed isKindOfClass:[NSDictionary class]]) {
        ValencedLog(@"Themes: %@ parse error %@", method, error.localizedDescription ?: @"unparseable");
        [NSException raise:NSInvalidArgumentException format:@"Invalid JSON"];
    }
    return parsed;
}

static NSString *VTHEmojiPreviewKey(NSString *images, NSString *font) {
    NSMutableString *key = [NSMutableString stringWithFormat:@"%@|%@", images ?: @"", font ?: @""];
    if (font.length && ![font isEqualToString:VTHSystemEmojiFont]) {
        NSDictionary *attributes = [[NSFileManager defaultManager] attributesOfItemAtPath:font error:nil];
        [key appendFormat:@"|%@", attributes[NSFileModificationDate]];
    }
    return [NSString stringWithFormat:@"%lx", (unsigned long)key.hash];
}

static BOOL VTHIsAlphanumeric(NSString *value) {
    if (value.length == 0) return NO;
    NSCharacterSet *allowed = [NSCharacterSet alphanumericCharacterSet];
    return [value rangeOfCharacterFromSet:[allowed invertedSet]].location == NSNotFound;
}

static NSString *VTHImportBackground(NSString *uri, VTHStateStore *store) {
    NSURL *sourceURL = nil;
    if ([uri rangeOfString:@"://"].location != NSNotFound) {
        sourceURL = [NSURL URLWithString:uri];
    } else {
        sourceURL = [NSURL fileURLWithPath:uri];
    }

    NSString *sourcePath = sourceURL.isFileURL ? sourceURL.path : nil;
    if (sourcePath.length == 0 || ![[NSFileManager defaultManager] fileExistsAtPath:sourcePath]) {
        ValencedLog(@"Themes: importBackground cannot read %@", uri);
        [NSException raise:NSInvalidArgumentException format:@"Cannot read %@", uri];
    }

    NSString *dir = [store.storageDir stringByAppendingPathComponent:VTHBackgroundsDir];
    NSError *error = nil;
    if (![[NSFileManager defaultManager] createDirectoryAtPath:dir
                                  withIntermediateDirectories:YES
                                                   attributes:nil
                                                        error:&error]) {
        ValencedLog(@"Themes: importBackground cannot create %@: %@", dir, error.localizedDescription);
        [NSException raise:NSPOSIXErrorDomain format:@"Cannot create backgrounds directory"];
    }

    NSString *extension = sourceURL.pathExtension;
    if (extension.length < 1 || extension.length > 5 || !VTHIsAlphanumeric(extension)) extension = @"";

    long long millis = (long long)([[NSDate date] timeIntervalSince1970] * 1000.0);
    NSString *fileName = [NSString stringWithFormat:@"%lld%@", millis,
        extension.length ? [@"." stringByAppendingString:extension] : @""];
    NSString *file = [dir stringByAppendingPathComponent:fileName];

    [[NSFileManager defaultManager] removeItemAtPath:file error:nil];
    if (![[NSFileManager defaultManager] copyItemAtPath:sourcePath toPath:file error:&error]) {
        ValencedLog(@"Themes: importBackground cannot copy %@: %@", uri, error.localizedDescription);
        [NSException raise:NSInvalidArgumentException format:@"Cannot read %@", uri];
    }

    NSString *selected = store.state.background.path;
    NSFileManager *fm = [NSFileManager defaultManager];
    for (NSString *name in [fm contentsOfDirectoryAtPath:dir error:nil]) {
        NSString *path = [dir stringByAppendingPathComponent:name];
        if (![path isEqualToString:file] && ![path isEqualToString:selected])
            [fm removeItemAtPath:path error:nil];
    }

    return file;
}

@interface VTHThemesPlugin : NSObject <Plugin>
@end

@implementation VTHThemesPlugin {
    NSMutableDictionary<NSString *, VTHEmojiApplier *> *_emojiPreviews;
    NSString *_emojiPreviewRoot;
}

- (instancetype)init {
    if ((self = [super init])) {
        _emojiPreviews = [NSMutableDictionary dictionary];
    }
    return self;
}

- (void)registerMethods {
    RegisterNativeMethod(@"valenced.themes.getState", ^id(NSArray *args) {
        VTHThemesState *state = [[VTHStateStore sharedStore] load];
        NSDictionary   *json  = [state toJson];

        NSError *error = nil;
        NSData *data = [NSJSONSerialization dataWithJSONObject:json options:0 error:&error];
        NSString *str = data ? [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] : @"{}";
        if (error) {
            ValencedLog(@"Themes: getState JSON error %@", error.localizedDescription);
            str = @"{\"format\":1}";
        }
        return str;
    });

    RegisterNativeMethod(@"valenced.themes.setColors", ^id(NSArray *args) {
        id jsonArg = args.count > 0 ? args[0] : [NSNull null];
        if (jsonArg == [NSNull null] || !jsonArg) {
            [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
                return [[VTHThemesState alloc] initWithFormat:s.format colors:nil fonts:s.fonts icons:s.icons emoji:s.emoji background:s.background];
            }];
            [[VTHColorApplier sharedApplier] apply:nil];
            return nil;
        }

        NSDictionary *parsed = VTHParseJSONArgument(jsonArg, @"setColors");
        VTHColorsSelection *selection = VTHColorsSelectionOf(parsed);
        [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
            return [[VTHThemesState alloc] initWithFormat:s.format colors:selection fonts:s.fonts icons:s.icons emoji:s.emoji background:s.background];
        }];
        [[VTHColorApplier sharedApplier] apply:selection];
        return nil;
    });

    RegisterNativeMethod(@"valenced.themes.setFonts", ^id(NSArray *args) {
        id jsonArg = args.count > 0 ? args[0] : [NSNull null];
        if (jsonArg == [NSNull null] || !jsonArg) {
            [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
                return [[VTHThemesState alloc] initWithFormat:s.format colors:s.colors fonts:nil icons:s.icons emoji:s.emoji background:s.background];
            }];
            return nil;
        }

        NSDictionary *parsed = VTHParseJSONArgument(jsonArg, @"setFonts");
        VTHFontsSelection *selection = VTHFontsSelectionOf(parsed);
        [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
            return [[VTHThemesState alloc] initWithFormat:s.format colors:s.colors fonts:selection icons:s.icons emoji:s.emoji background:s.background];
        }];
        return nil;
    });

    RegisterNativeMethod(@"valenced.themes.setIcons", ^id(NSArray *args) {
        id jsonArg = args.count > 0 ? args[0] : [NSNull null];
        if (jsonArg == [NSNull null] || !jsonArg) {
            [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
                return [[VTHThemesState alloc] initWithFormat:s.format colors:s.colors fonts:s.fonts icons:nil emoji:s.emoji background:s.background];
            }];
            return nil;
        }

        NSDictionary *parsed = VTHParseJSONArgument(jsonArg, @"setIcons");
        VTHIconsSelection *selection = VTHIconsSelectionOf(parsed);
        [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
            return [[VTHThemesState alloc] initWithFormat:s.format colors:s.colors fonts:s.fonts icons:selection emoji:s.emoji background:s.background];
        }];
        return nil;
    });

    RegisterNativeMethod(@"valenced.themes.setEmoji", ^id(NSArray *args) {
        id jsonArg = args.count > 0 ? args[0] : [NSNull null];
        if (jsonArg == [NSNull null] || !jsonArg) {
            [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
                return [[VTHThemesState alloc] initWithFormat:s.format colors:s.colors fonts:s.fonts icons:s.icons emoji:nil background:s.background];
            }];
            return nil;
        }

        NSDictionary *parsed = VTHParseJSONArgument(jsonArg, @"setEmoji");
        VTHEmojiSelection *selection = VTHEmojiSelectionOf(parsed);
        [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
            return [[VTHThemesState alloc] initWithFormat:s.format colors:s.colors fonts:s.fonts icons:s.icons emoji:selection background:s.background];
        }];
        return nil;
    });

    RegisterNativeMethod(@"valenced.themes.setBackground", ^id(NSArray *args) {
        id jsonArg = args.count > 0 ? args[0] : [NSNull null];
        if (jsonArg == [NSNull null] || !jsonArg) {
            [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
                return [[VTHThemesState alloc] initWithFormat:s.format colors:s.colors fonts:s.fonts icons:s.icons emoji:s.emoji background:nil];
            }];
            return nil;
        }

        NSDictionary *parsed = VTHParseJSONArgument(jsonArg, @"setBackground");
        if (![parsed[@"source"] isKindOfClass:[NSString class]]) {
            ValencedLog(@"Themes: setBackground expects a source");
            [NSException raise:NSInvalidArgumentException format:@"Invalid argument"];
        }
        VTHBackgroundSettings *selection = VTHBackgroundSettingsOf(parsed);
        [[VTHStateStore sharedStore] update:^VTHThemesState *(VTHThemesState *s) {
            return [[VTHThemesState alloc] initWithFormat:s.format colors:s.colors fonts:s.fonts icons:s.icons emoji:s.emoji background:selection];
        }];
        return nil;
    });

    RegisterNativeMethod(@"valenced.themes.importBackground", ^id(NSArray *args) {
        id uriArg = args.count > 0 ? args[0] : [NSNull null];
        if (![uriArg isKindOfClass:[NSString class]]) {
            ValencedLog(@"Themes: importBackground expects a string");
            [NSException raise:NSInvalidArgumentException format:@"Invalid argument"];
        }
        return VTHImportBackground(uriArg, [VTHStateStore sharedStore]);
    });

    RegisterNativeMethod(@"valenced.themes.previewFont", ^id(NSArray *args) {
        id jsonArg = args.count > 0 ? args[0] : [NSNull null];
        NSDictionary *parsed = VTHParseJSONArgument(jsonArg, @"previewFont");

        NSString *name = VTHOptString(parsed, @"name") ?: @"";
        if (![name hasPrefix:VTHFontPreviewPrefix]) {
            [NSException raise:NSInvalidArgumentException
                        format:@"Preview font names start with %@", VTHFontPreviewPrefix];
        }

        NSArray *variantsJson = nil;
        id variantsValue = parsed[@"variants"];
        if ([variantsValue isKindOfClass:[NSArray class]]) variantsJson = variantsValue;

        NSMutableArray<VTHFontVariant *> *variants = [NSMutableArray array];
        for (id variant in variantsJson)
            if ([variant isKindOfClass:[NSDictionary class]])
                [variants addObject:VTHFontVariantOf(variant)];

        [[VTHFontApplier sharedApplier] registerPreviewFamily:name variants:variants];
        return nil;
    });

    RegisterNativeMethod(@"valenced.themes.previewEmoji", ^id(NSArray *args) {
        id jsonArg = args.count > 0 ? args[0] : [NSNull null];
        NSDictionary *parsed = VTHParseJSONArgument(jsonArg, @"previewEmoji");

        NSDictionary *pack = bridgeDict(parsed, @"pack");
        NSArray *codepoints = nil;
        id cps = parsed[@"codepoints"];
        if ([cps isKindOfClass:[NSArray class]]) codepoints = cps;

        VTHEmojiApplier *override = nil;
        if (pack) {
            NSString *images = VTHOptString(pack, @"images");
            NSString *font = VTHOptString(pack, @"font");
            if (images.length || font.length) {
                NSString *key = VTHEmojiPreviewKey(images, font);
                override = _emojiPreviews[key];
                if (!override) {
                    NSString *cacheDir = [_emojiPreviewRoot stringByAppendingPathComponent:key];
                    override = [[VTHEmojiApplier alloc] initWithCacheDirectory:cacheDir];
                    VTHEmojiSelection *selection = [[VTHEmojiSelection alloc] initWithPlugin:@""
                                                                                       group:@""
                                                                                        pack:@""
                                                                                      images:images
                                                                                        font:font];
                    [override apply:selection];
                    _emojiPreviews[key] = override;
                }
            }
        }

        NSString *discordCache = [_emojiPreviewRoot stringByAppendingPathComponent:@"discord"];
        NSMutableArray *result = [NSMutableArray array];
        for (id cp in codepoints) {
            NSString *name = [NSString stringWithFormat:@"emoji-%@.png", [cp description]];
            NSString *path = [override overridePathForAsset:name];
            if (!path) path = VTHDiscordEmojiPathForAsset(name, discordCache);
            [result addObject:path ? path : [NSNull null]];
        }

        NSData *resData = [NSJSONSerialization dataWithJSONObject:result options:0 error:nil];
        NSString *resStr = resData ? [[NSString alloc] initWithData:resData encoding:NSUTF8StringEncoding] : @"[]";
        return resStr;
    });
}

- (void)start:(PluginScope *)scope {
    VTHStateStore *store = [VTHStateStore sharedStore];
    [store setStorageDir:scope.storageDir];

    _emojiPreviewRoot = [scope.storageDir stringByAppendingPathComponent:VTHEmojiPreviewDir];
    [_emojiPreviews removeAllObjects];
    [[NSFileManager defaultManager] removeItemAtPath:_emojiPreviewRoot error:nil];

    // Register bridge methods before applying packs so callers never see a half-started plugin.
    [self registerMethods];

    @try {
        VTHThemesState *state = [store load];
        if (state.colors) [[VTHColorApplier sharedApplier] apply:state.colors];
        if (state.fonts) [[VTHFontApplier sharedApplier] apply:state.fonts];
        if (state.icons) [[VTHIconApplier sharedApplier] apply:state.icons];
        if (state.emoji && (state.emoji.images.length || state.emoji.font.length))
            [[VTHEmojiApplier sharedApplier] apply:state.emoji];
    } @catch (NSException *exception) {
        ValencedLog(@"Themes: failed to apply saved state: %@", exception.reason ?: @"unknown error");
    }
}

- (void)stop:(PluginScope *)scope {
    for (NSString *name in VTHThemeMethodNames()) UnregisterNativeMethod(name);

    [_emojiPreviews removeAllObjects];

    [[VTHColorApplier sharedApplier] apply:nil];
    [[VTHFontApplier sharedApplier] apply:nil];
    [[VTHFontApplier sharedApplier] clearPreviews];
    [[VTHIconApplier sharedApplier] apply:nil];
    [[VTHEmojiApplier sharedApplier] apply:nil];
}

@end

extern "C" __attribute__((visibility("default"))) id<Plugin> ValencedPluginMain(void) {
    return [[VTHThemesPlugin alloc] init];
}

NS_ASSUME_NONNULL_END
