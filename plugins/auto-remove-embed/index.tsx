import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import type { RemoveEmbedOptions } from './removeEmbed'
import { DEFAULT_OPTIONS, removeEmbeds } from './removeEmbed'
import SettingsComponent from './settings'

interface Message {
  content?: string
}

interface MessageActions {
  sendMessage: (
    channelId: string,
    message: Message,
    clearDraft: boolean,
    options?: { location?: string },
  ) => unknown
}

export default plugin<{ jsonStorage: RemoveEmbedOptions }>({
  jsonStorage: {
    load: true,
    default: DEFAULT_OPTIONS,
  },

  start({ cleanup, jsonStorage }) {
    cleanup(
      getModules(withProps<MessageActions>('sendMessage'), module => {
        cleanup(
          instead(module, 'sendMessage', (args, original) => {
            const message = args[1] as Message | undefined
            const content = message?.content

            if (typeof content !== 'string' || content.startsWith('/')) {
              return original(...args)
            }

            const options = { ...DEFAULT_OPTIONS, ...jsonStorage.cache }
            const transformed = removeEmbeds(content, options)
            if (transformed !== content) {
              args[1] = { ...message, content: transformed }
            }

            return original(...args)
          }),
        )
      }),
    )
  },

  SettingsComponent,
})
