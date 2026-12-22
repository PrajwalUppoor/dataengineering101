import type { More } from '../more'
import { p01_09 } from './p01-09'
import { p10_19 } from './p10-19'
import { p20_29 } from './p20-29'
import { p30_38 } from './p30-38'
import { p39_43 } from './p39-43'
import { p44_48 } from './p44-48'

export const MORE: Record<number, More> = { ...p01_09, ...p10_19, ...p20_29, ...p30_38, ...p39_43, ...p44_48 }
