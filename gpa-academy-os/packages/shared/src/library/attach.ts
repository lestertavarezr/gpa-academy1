import { FLAP_CATALOG, type Difficulty } from '../flaps/catalog';
import { FLAP_MODELS } from '../flaps/models';
import { FIGURE_FIT_NOTICE } from '../flaps/types';
import { SUTURE_CATALOG } from '../sutures/catalog';
import type { ModuleId, ReviewStatus } from '../common/types';
import { TEXTS } from './content';

export interface LibraryEntry {
  id: string;
  module: ModuleId;
  name: string;
  kind: string;
  specialty: string;
  region: string;
  difficulty: Difficulty;
  interactive: boolean;
  /** Estado de revisión por experto. Cambiar a 'aprobada' en el catálogo de la técnica cuando el Dr. Lester la valide. */
  revisionExperto: ReviewStatus;
  summary: string;
  description: string;
  steps: string[];
  notes: string[];
  references: string[];
  catalogNote?: string;
}

export const EDUCATIONAL_NOTICE =
  'Contenido educativo de simulación sobre una figura de práctica. No sustituye la formación quirúrgica ni constituye una recomendación clínica. Todo el contenido está pendiente de revisión por experto.';

const figureFit = (id: string): boolean => !!FLAP_MODELS[id]?.caseDef(FLAP_MODELS[id].defaultParams).figureFit;

/** Une el catálogo de colgajos y suturas con el texto de cada ficha. */
export const LIBRARY: LibraryEntry[] = [
  ...FLAP_CATALOG.map((f) => ({ f, module: 'colgajos' as const })),
  ...SUTURE_CATALOG.map((f) => ({ f, module: 'suturas' as const })),
].map(({ f, module }) => {
  const t = TEXTS[f.id];
  if (!t) throw new Error(`Falta el texto de la ficha ${f.id}`);
  return {
    id: f.id, module, name: f.name, kind: f.kind, specialty: f.specialty, region: f.region, difficulty: f.difficulty,
    interactive: f.interactive, revisionExperto: f.revisionExperto, summary: t.description.split('. ')[0].replace(/\.$/, '') + '.',
    description: t.description, steps: t.steps, notes: figureFit(f.id) ? [FIGURE_FIT_NOTICE, ...t.notes] : t.notes, references: t.references, catalogNote: f.catalogNote,
  };
});

export const LIBRARY_BY_ID: Record<string, LibraryEntry> = Object.fromEntries(LIBRARY.map((e) => [e.id, e]));
export const getLibraryEntry = (id: string): LibraryEntry | undefined => LIBRARY_BY_ID[id];

export const LIBRARY_COUNTS = {
  total: LIBRARY.length,
  interactive: LIBRARY.filter((e) => e.interactive).length,
  catalog: LIBRARY.filter((e) => !e.interactive).length,
  suturasInteractive: LIBRARY.filter((e) => e.module === 'suturas' && e.interactive).length,
  colgajosInteractive: LIBRARY.filter((e) => e.module === 'colgajos' && e.interactive).length,
  suturasCatalog: LIBRARY.filter((e) => e.module === 'suturas' && !e.interactive).length,
  colgajosCatalog: LIBRARY.filter((e) => e.module === 'colgajos' && !e.interactive).length,
};

export type { Difficulty };
