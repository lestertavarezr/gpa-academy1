/** Iconos de línea (24×24, trazo 1,75) con un mismo dibujo en toda la app. Son decorativos: el nombre va siempre en el texto o en aria-label. */
const PATHS = {
  // Instrumentos
  explorar: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.6 2.6 3.9 5.6 3.900 9s-1.300 6.400-3.900 9M12 3c-2.600 2.600-3.900 5.600-3.900 9s1.300 6.400 3.900 9',
  bisturi: 'M20.500 3.500l-9 9M11.500 12.500l-3-3 7.600-7.100a2.100 2.100 0 013 3zM8.500 9.500L3 21c4.200-.6 7-2.700 8.500-8.500',
  pinzas: 'M12 3c-5 4-5.800 11-1.600 18M12 3c5 4 5.800 11 1.600 18M8 12h2.200M13.800 12H16',
  sutura: 'M5.500 12.500a7 7 0 0013.300 1.800M18.800 14.300l1.700-2.600M5.500 12.500C3.500 8.500 6 4 9 4s3 3.500 1 4.500S6.500 7 9.500 5.500 17 4 20 6',
  deshacer: 'M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3',
  reiniciar: 'M4 12a8 8 0 108-8 8.500 8.500 0 00-6 2.500L4 8.500M4 4v4.500h4.500',
  // Interfaz
  ampliar: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
  reducir: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5',
  panel: 'M4 5h16v14H4zM15 5v14',
  volver: 'M15 5l-7 7 7 7',
  abajo: 'M6 9l6 6 6-6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  cerrar: 'M6 6l12 12M18 6L6 18',
  info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 7.800v.2',
  candado: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3',
  reproducir: 'M8 5l11 7-11 7z',
  salir: 'M10 5H5v14h5M14 8l4 4-4 4M18 12H9',
  filtros: 'M4 6h16M7 12h10M10 18h4',
  // Menú
  inicio: 'M3 12l9-8 9 8M5 10v10h14V10',
  ruta: 'M5 19a2 2 0 100-4 2 2 0 000 4zM19 9a2 2 0 100-4 2 2 0 000 4zM7 17h6a3 3 0 000-6h-2a3 3 0 010-6h6',
  libro: 'M4 5h6a3 3 0 013 3v12a2 2 0 00-2-2H4zM20 5h-6a3 3 0 00-3 3v12a2 2 0 012-2h7z',
  matraz: 'M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3',
  evaluacion: 'M9 12l2 2 4-4M5 4h14v16H5z',
  barras: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  grupo: 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 20a8 8 0 0116 0',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden><path d={PATHS[name]} /></svg>;
}
