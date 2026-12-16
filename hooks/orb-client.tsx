import type { ClientModule } from 'claude-code'

import { orbFrame } from './orb'
import type { OrbProps } from './orb'

const MAX = 24
const MIN = 6

const Orb: ClientModule<OrbProps, number> = (props, surface) => {
  const { Box, Text } = surface.elements
  if (surface.state === undefined) {
    surface.setState(0)
    surface.every(90, () => {
      if (!surface.isWindowFocused || surface.isMotionReduced) return
      surface.setState((surface.state ?? 0) + 1)
    })
  }
  const cols = Math.min(surface.columns, MAX)
  if (cols < MIN) return <Box />
  const t = surface.isMotionReduced ? 0 : (surface.state ?? 0)
  return (
    <Box flexDirection="column">
      {orbFrame(props, t, cols).map((line, i) => (
        <Text key={`r${i}`} color={props.color}>{line}</Text>
      ))}
    </Box>
  )
}

export default Orb
