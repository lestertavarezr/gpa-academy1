import { join } from 'node:path';
import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from '@react-pdf/renderer';
import { breakdown, noIssues, formatDate, formatScore, formatTime, MODE_NAME, verdict } from './format';
import type { Issue, Report } from './report';

const font = (weight: number) =>
  join(process.cwd(), `node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-${weight}-normal.woff`);
Font.register({
  family: 'Instrument Sans',
  fonts: [
    { src: font(400), fontWeight: 400 },
    { src: font(600), fontWeight: 600 },
  ],
});
// Spanish words must not be split with the default English rules.
Font.registerHyphenationCallback((word) => [word]);

const [ink, muted, accent, danger, line] = ['#13262a', '#4c6267', '#0b6169', '#a8231c', '#cbd6d7'];
const s = StyleSheet.create({
  page: { padding: 44, paddingBottom: 60, fontFamily: 'Instrument Sans', fontSize: 10, lineHeight: 1.4, color: ink },
  brand: { color: accent, fontWeight: 600, marginBottom: 14 },
  title: { fontSize: 20, fontWeight: 600, lineHeight: 1.2, marginBottom: 4 },
  muted: { color: muted },
  strong: { fontWeight: 600 },
  h2: { fontSize: 13, fontWeight: 600, marginTop: 18, marginBottom: 6 },
  h3: { fontWeight: 600, marginTop: 10, marginBottom: 4, color: accent },
  result: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 16, marginBottom: 4 },
  total: { fontSize: 34, fontWeight: 600, lineHeight: 1 },
  row: { flexDirection: 'row', borderTop: `1 solid ${line}`, paddingVertical: 4 },
  pending: { color: '#6a4700', backgroundColor: '#fdf0d2', padding: 5, marginTop: 8 },
  issue: { borderLeft: `2 solid ${line}`, paddingLeft: 8, marginBottom: 8 },
  footer: { position: 'absolute', bottom: 28, left: 44, right: 44, flexDirection: 'row', fontSize: 8, color: muted },
});

function Row({ cells, widths, head }: { cells: string[]; widths: number[]; head?: boolean }) {
  return (
    <View style={[s.row, head ? { borderTopWidth: 0 } : {}]} wrap={false}>
      {cells.map((c, i) => (
        <Text key={i} style={[{ width: `${widths[i]}%`, paddingRight: 6 }, head ? s.muted : {}]}>
          {c}
        </Text>
      ))}
    </View>
  );
}

function IssueBox({ issue: i }: { issue: Issue }) {
  if (i.kind === 'order') {
    return (
      <View style={s.issue}>
        <Text>
          <Text style={s.strong}>Fuera de orden{i.times > 1 ? ` (${i.times} veces)` : ''}: </Text>
          {i.did}
        </Text>
        <Text>Correspondía: {i.expected}</Text>
      </View>
    );
  }
  return (
    <View style={s.issue}>
      <Text style={s.strong}>{i.question}</Text>
      <Text>Respondiste: {i.chosen}</Text>
      <Text>Respuesta correcta: {i.correct}</Text>
      <Text style={s.muted}>{i.rationale}</Text>
    </View>
  );
}

function ReportDocument({ report: r }: { report: Report & { owner: string | null } }) {
  const bad = r.status === 'failed_critical' || r.score.passed === false;
  const detailed = r.phases.filter((p) => p.issues.length > 0);
  const phaseWidths = [44, 14, 14, 14, 14];
  return (
    <Document title={`Reporte: ${r.title}`} author="GPA Academy" language="es">
      <Page size="LETTER" style={s.page}>
        <Text style={s.brand}>GPA SurgiSim</Text>
        <Text style={s.title}>{r.title}</Text>
        {r.owner && <Text style={s.strong}>{r.owner}</Text>}
        <Text style={s.muted}>
          Modo {MODE_NAME[r.mode]}, {formatDate(r.startedAt)}
        </Text>

        <View style={s.result}>
          <Text style={s.total}>{formatScore(r.score.total)}</Text>
          <Text style={s.muted}>de 100</Text>
          <Text style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.2, color: bad ? danger : accent }}>
            {verdict({ status: r.status, passed: r.score.passed })}
          </Text>
        </View>
        <Text style={s.muted}>
          Tiempo: {formatTime(r.elapsedSec)} de {formatTime(r.timeLimitSec)}. Se aprueba con{' '}
          {formatScore(r.passingScore)} en modo Evaluación y sin errores críticos.
        </Text>
        {!r.reviewed && <Text style={s.pending}>Contenido pendiente de revisión clínica.</Text>}

        {r.failure && (
          <View wrap={false}>
            <Text style={[s.h2, { color: danger }]}>Error crítico</Text>
            <Text style={s.strong}>{r.failure.consequence}</Text>
            <Text>{r.failure.rationale}</Text>
          </View>
        )}

        <Text style={s.h2}>Componentes</Text>
        <Row head cells={['Componente', 'Peso', 'Nota']} widths={[60, 20, 20]} />
        {breakdown(r).map((b) => (
          <Row key={b.name} cells={[b.name, `${b.weight} %`, b.value]} widths={[60, 20, 20]} />
        ))}

        <Text style={s.h2} minPresenceAhead={60}>
          Por fase
        </Text>
        <Row head cells={['Fase', 'Nota', 'Precisión', 'Orden', 'Decisiones']} widths={phaseWidths} />
        {r.phases.map((p) => (
          <Row
            key={p.title}
            cells={
              p.score === null
                ? [p.title, 'No realizada']
                : [p.title, ...[p.score, p.precision, p.order, p.decisions].map(formatScore)]
            }
            widths={p.score === null ? [44, 56] : phaseWidths}
          />
        ))}

        <Text style={s.h2} minPresenceAhead={130}>
          Qué repasar
        </Text>
        {detailed.length === 0 && <Text>{noIssues(r.status)}</Text>}
        {detailed.map((p) => {
          const title = <Text style={s.h3}>{p.title}</Text>;
          return p.issues.map((issue, n) => (
            // The title travels with the first item, never alone at the foot of a page.
            <View key={`${p.title}-${n}`} wrap={false}>
              {n === 0 && title}
              <IssueBox issue={issue} />
            </View>
          ));
        })}

        <Text style={s.h2} minPresenceAhead={40}>
          Referencias del módulo
        </Text>
        {r.references.map((x) => (
          <Text key={x} style={s.muted}>
            {x}
          </Text>
        ))}

        <View style={s.footer} fixed>
          <Text style={{ flex: 1 }}>
            Material educativo. No sustituye la formación supervisada ni acredita competencia clínica.
          </Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** The font has no subscripts, as in CO₂. */
const printable = <T,>(value: T): T =>
  JSON.parse(JSON.stringify(value).replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)));

export const reportPdf = (report: Report & { owner: string | null }): Promise<Buffer> =>
  renderToBuffer(<ReportDocument report={printable(report)} />);
