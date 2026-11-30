import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import { DEFAULT_OPTIONS } from './tsundereify'
import type { TsundereOptions } from './tsundereify'

interface Settings extends TsundereOptions {
  enabled: boolean
}

type SettingComponentProps = ComponentProps<
  PluginSettingsComponent<{ jsonStorage: Settings }>
>

const { Stack, TableRowGroup, TableSwitchRow } = Design

export default function SettingsComponent({
  api: { jsonStorage: storage },
}: SettingComponentProps) {
  const settings = { enabled: false, ...DEFAULT_OPTIONS, ...storage.use() }
  const toggle = (key: keyof TsundereOptions | 'enabled') => (value: boolean) =>
    storage.set({ ...settings, [key]: value })

  return (
    <Page>
      <Stack spacing={24}>
        <TableRowGroup title="General">
          <TableSwitchRow
            icon={<TableRowAssetIcon name="HeartIcon" />}
            label="Tsundere Mode"
            subLabel="Rewrite your outgoing messages in a playful tsundere style."
            value={settings.enabled}
            onValueChange={toggle('enabled')}
          />
        </TableRowGroup>
        <TableRowGroup title="Style">
          <TableSwitchRow
            label="Stuttering"
            subLabel="Convert please to p-please and add stutters; also replace exclamation marks with tsundere bursts."
            value={settings.stutter}
            onValueChange={toggle('stutter')}
          />
          <TableSwitchRow
            label="Openings"
            subLabel="Add a tsundere opening line."
            value={settings.openings}
            onValueChange={toggle('openings')}
          />
          <TableSwitchRow
            label="Asides"
            subLabel="Add a short parenthetical aside."
            value={settings.asides}
            onValueChange={toggle('asides')}
          />
          <TableSwitchRow
            label="Endings"
            subLabel="Add closing lines and question endings."
            value={settings.endings}
            onValueChange={toggle('endings')}
          />
          <TableSwitchRow
            label="Special replies"
            subLabel="Use custom replies for greetings, thanks and reactions."
            value={settings.reactions}
            onValueChange={toggle('reactions')}
          />
        </TableRowGroup>
      </Stack>
    </Page>
  )
}
