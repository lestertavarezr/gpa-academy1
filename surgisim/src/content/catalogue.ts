/**
 * Procedures planned for the simulator, in teaching groups. One is playable when
 * a content file with the same id exists; the rest are listed as in preparation.
 */
export const catalogue: { group: string; items: { id: string; title: string }[] }[] = [
  {
    group: 'Hepatobiliar, bazo y suprarrenal',
    items: [
      { id: 'colecistectomia-laparoscopica', title: 'Colecistectomía laparoscópica' },
      { id: 'fenestracion-quiste-hepatico', title: 'Fenestración laparoscópica de quiste hepático' },
      { id: 'esplenectomia-laparoscopica', title: 'Esplenectomía laparoscópica' },
      { id: 'suprarrenalectomia-izquierda', title: 'Suprarrenalectomía izquierda laparoscópica' },
    ],
  },
  {
    group: 'Apéndice e intestino delgado',
    items: [
      { id: 'apendicectomia-laparoscopica', title: 'Apendicectomía laparoscópica' },
      { id: 'adhesiolisis-laparoscopica', title: 'Adhesiólisis laparoscópica' },
      { id: 'diverticulectomia-meckel', title: 'Diverticulectomía de Meckel laparoscópica' },
      { id: 'reseccion-intestino-delgado', title: 'Resección de intestino delgado' },
      { id: 'creacion-ileostomia-asa', title: 'Creación de ileostomía en asa' },
      { id: 'cierre-ileostomia-asa', title: 'Cierre de ileostomía en asa' },
    ],
  },
  {
    group: 'Pared abdominal',
    items: [
      { id: 'hernioplastia-lichtenstein', title: 'Hernioplastia abierta de Lichtenstein' },
      { id: 'hernioplastia-tapp', title: 'Hernioplastia laparoscópica TAPP' },
      { id: 'hernia-umbilical-abierta', title: 'Reparación abierta de hernia umbilical' },
      { id: 'reparacion-retromuscular', title: 'Reparación retromuscular con malla (sublay)' },
    ],
  },
  {
    group: 'Estómago, esófago y duodeno',
    items: [
      { id: 'reseccion-gastrica-cuna', title: 'Resección gástrica en cuña laparoscópica' },
      { id: 'reparacion-ulcera-duodenal', title: 'Reparación laparoscópica de úlcera duodenal' },
      { id: 'funduplicatura-nissen', title: 'Funduplicatura de Nissen' },
      { id: 'gastrectomia-manga', title: 'Gastrectomía en manga' },
      { id: 'bypass-gastrico-y-roux', title: 'Bypass gástrico en Y de Roux laparoscópico' },
    ],
  },
  {
    group: 'Colon',
    items: [
      { id: 'sigmoidectomia-laparoscopica', title: 'Sigmoidectomía laparoscópica' },
      { id: 'hemicolectomia-derecha', title: 'Hemicolectomía derecha laparoscópica' },
    ],
  },
];
