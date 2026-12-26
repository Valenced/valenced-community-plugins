import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import { DEFAULT_OPTIONS } from './removeEmbed'
import type { RemoveEmbedOptions } from './removeEmbed'

type SettingComponentProps = ComponentProps<
  PluginSettingsComponent<{ jsonStorage: RemoveEmbedOptions }>
>

const { Stack, TableRowGroup, TableSwitchRow } = Design

export default function SettingsComponent({
  api: { jsonStorage: storage },
}: SettingComponentProps) {
  const settings = { ...DEFAULT_OPTIONS, ...storage.use() }
  const toggle = (key: keyof RemoveEmbedOptions) => (value: boolean) =>
    storage.set({ ...settings, [key]: value })

  return (
    <Page>
      <Stack spacing={24}>
        <TableRowGroup title="General">
          <TableSwitchRow
            label="Remove embeds"
            subLabel="Links you send won't show an embed preview. Only affects messages you send."
            value={settings.enabled}
            onValueChange={toggle('enabled')}
          />
          <TableSwitchRow
            label="Keep GIFs"
            subLabel="Leave Klipy, Tenor, Giphy and direct .gif links alone so GIFs still play."
            value={settings.keepGifs}
            onValueChange={toggle('keepGifs')}
          />
        </TableRowGroup>
      </Stack>
    </Page>
  )
}
