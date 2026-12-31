const YT_MUSIC_ICON_URI = "https://music.youtube.com/img/favicon_144.png";

const SPOTIFY_URL_REGEX =
  /(?:spotify:(?:track|album|playlist|artist):([a-zA-Z0-9]+)|https?:\/\/(?:open\.spotify\.com\/(?:track|album|playlist|artist)\/([a-zA-Z0-9]+)|spotify\.link\/[^\s]+|spotify\.app\.link\/[^\s]+|spoti\.fi\/[^\s]+))/i;

function extractTrackId(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const match = input.match(
    /(?:spotify:track:|open\.spotify\.com\/track\/)([a-zA-Z0-9]+)/i
  );
  return match ? match[1] : null;
}

function isSpotifyUrl(input: unknown): boolean {
  return typeof input === "string" && SPOTIFY_URL_REGEX.test(input);
}

async function resolveSpotifyTitle(trackUrlOrId: string, v: any): Promise<string | null> {
  const trackId =
    extractTrackId(trackUrlOrId) ||
    (/^[a-zA-Z0-9]{15,30}$/.test(trackUrlOrId) ? trackUrlOrId : null);

  // 1. Fast & most accurate: match exact sync_id in PresenceStore / SpotifyStore
  if (trackId) {
    try {
      const stores = v?.discord?.flux?.Stores;
      const myAct = stores?.SpotifyStore?.getActivity?.();
      if (myAct?.sync_id === trackId && (myAct.details || myAct.state)) {
        return [myAct.details, myAct.state].filter(Boolean).join(" ");
      }
      const presences = stores?.PresenceStore?.getState?.()?.presences;
      if (presences && typeof presences === "object") {
        for (const key of Object.keys(presences)) {
          const acts = presences[key]?.activities || [];
          const hit = acts.find((a: any) => a?.sync_id === trackId);
          if (hit?.details || hit?.state) {
            return [hit.details, hit.state].filter(Boolean).join(" ");
          }
        }
      }
    } catch {
      // Fall through to HTML/oEmbed lookup
    }
  }

  const spotifyUrl = trackId
    ? `https://open.spotify.com/track/${trackId}`
    : trackUrlOrId;

  // 2. Fetch Spotify page metadata so we get BOTH song title AND artist
  try {
    const res = await fetch(spotifyUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36",
      },
    });
    if (res.ok) {
      const html = await res.text();
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      if (titleMatch?.[1]) {
        const cleaned = titleMatch[1]
          .replace(/\s*\|\s*Spotify$/i, "")
          .replace(/\s*-\s*song(?:\s+and\s+lyrics)?\s+by\s+/i, " ")
          .trim();
        if (cleaned) return cleaned;
      }
      const ogTitle = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)?.[1];
      const ogDesc = html.match(/<meta\s+property="og:description"\s+content="([^"]+)"/i)?.[1];
      if (ogTitle && ogDesc) {
        const artist = ogDesc.split("·")[0]?.trim();
        if (artist) return `${ogTitle.trim()} ${artist}`;
      }
    }
  } catch {
    // Fall through to oEmbed
  }

  // 3. Final fallback: oEmbed (title only)
  try {
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`
    );
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.title === "string" && data.title.trim()) {
        return data.title.trim();
      }
    }
  } catch {
    // Ignore network error
  }
  return null;
}

/**
 * Query YouTube Music's public InnerTube search endpoint for the exact top Song videoId.
 */
async function findYouTubeMusicVideoId(query: string): Promise<string | null> {
  try {
    const res = await fetch(
      "https://music.youtube.com/youtubei/v1/search?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Origin": "https://music.youtube.com",
          "Referer": "https://music.youtube.com/",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB_REMIX",
              clientVersion: "1.20260101.01.00",
              hl: "en",
              gl: "US",
            },
          },
          query,
          // Filter directly to "Songs"
          params: "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D",
        }),
      }
    );

    if (!res.ok) return null;
    const text = await res.text();
    const match = text.match(/"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function redirectSpotifyUrlToYTMusic(
  spotifyUrl: string,
  rawOpenURL: (url: string) => any,
  v: any
) {
  const title = await resolveSpotifyTitle(spotifyUrl, v);
  if (!title) {
    return rawOpenURL("https://music.youtube.com");
  }

  const videoId = await findYouTubeMusicVideoId(title);

  if (videoId) {
    try {
      v?.discord?.actions?.ToastActionCreators?.open?.("YT_MUSIC_REDIRECT", {
        text: `Playing ${title} 🎵`,
      });
    } catch {}
    return rawOpenURL(`https://music.youtube.com/watch?v=${videoId}&autoplay=1`);
  }

  try {
    v?.discord?.actions?.ToastActionCreators?.open?.("YT_MUSIC_REDIRECT", {
      text: `${title} (no videoId — opening search)`,
    });
  } catch {}
  return rawOpenURL(
    `https://music.youtube.com/search?q=${encodeURIComponent(title)}`
  );
}

export default plugin({
  start({ cleanup }) {
    const v = (globalThis as any).valenced;
    const beforeJSX = v?.react?.jsxRuntime?.beforeJSX;
    const jsx = v?.react?.ReactJSXRuntime?.jsx;
    const Design = v?.discord?.design?.Design;
    const RN = v?.react?.ReactNative;

    const Linking =
      RN?.Linking ||
      v?.modules?.finders?.lookupModule?.((m: any) => typeof m?.openURL === "function");
    const rawOpenURL =
      typeof Linking?.openURL === "function" ? Linking.openURL.bind(Linking) : null;

    if (!beforeJSX || !Design) return;

    if (Linking && rawOpenURL && typeof v?.patcher?.instead === "function") {
      try {
        cleanup(
          v.patcher.instead(Linking, "openURL", (args: any[], orig: any) => {
            if (isSpotifyUrl(args[0])) {
              return redirectSpotifyUrlToYTMusic(args[0], rawOpenURL, v);
            }
            return orig(...args);
          })
        );
      } catch {
        // Ignore frozen Linking export
      }
    }

    // Only replace the button text & icon; leave "Listening to Spotify" untouched
    if (Design.Button) {
      cleanup(
        beforeJSX(Design.Button, (args: any[]) => {
          const [type, props, key] = args;
          if (!props || typeof props !== "object") return args;

          const text = typeof props.text === "string" ? props.text : "";
          if (!/play on spotify|youtube music/i.test(text)) return args;

          const iconElement =
            RN?.Image && typeof jsx === "function"
              ? jsx(RN.Image, {
                  source: { uri: YT_MUSIC_ICON_URI },
                  style: { width: 18, height: 18, borderRadius: 9, marginRight: 4 },
                  resizeMode: "contain",
                })
              : props.icon;

          return [
            type,
            {
              ...props,
              text: "Play on YouTube Music",
              icon: iconElement,
            },
            key,
          ];
        })
      );
    }
  },
});