import type { FlapModel } from './types';
import { limbergModel } from './limberg';
import { zplastyModel } from './zplasty';
import { advanceModel } from './advance';
import { rotationModel } from './rotation';
import { transpositionModel } from './transposition';
import { vyModel } from './vy';
import { bilobedModel } from './bilobed';
import { ozModel } from './oz';
import { addedModels } from './added';

export const FLAP_MODELS: Record<string, FlapModel> = Object.fromEntries(
  [limbergModel, zplastyModel, advanceModel, rotationModel, transpositionModel, vyModel, bilobedModel, ozModel, ...addedModels].map((m) => [m.id, m]),
);
export const getFlapModel = (id: string): FlapModel | undefined => FLAP_MODELS[id];
