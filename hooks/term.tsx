import type { ClientModule } from 'claude-code'

import { frame } from './braille'
import type { TermProps } from './braille'

type State = { t: number }

const Term: ClientModule<TermProps, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  const { columns, rows } = surface
  const t = surface.state?.t ?? 0
  if (surface.state === undefined) {
    surface.setState({ t: 0 })
    if (!surface.isMotionReduced) {
      surface.every(80, () => {
        if (!surface.isWindowFocused || surface.isMotionReduced) return
        surface.setState({ t: (surface.state?.t ?? 0) + 1 })
      })
    }
  }
  if (columns <= 0 || rows <= 0) return <Box />
  const lines = frame(props, t, columns, rows)
  return (
    <Box flexDirection="column">
      {lines.map((l, i) => (
        <Text key={String(i)} color={props.accent}>{l}</Text>
      ))}
    </Box>
  )
}

export default Term
