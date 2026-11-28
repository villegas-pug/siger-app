
import type { EChartsCoreOption } from 'echarts/core';
import { LabelN } from '../../domain/models/common.model';

export const CHART_COLORS = {
  navy: '#062a55', blue: '#2563eb', teal: '#0f766e', slate: '#5f6f85',
  extreme: '#dc2626', high: '#f97316', medium: '#f4b400', low: '#16a34a',
};

export function riskColor(label: string): string {
  const risk = label.toUpperCase();
  if (risk.includes('EXTREMO') && !risk.includes('ALTO')) return CHART_COLORS.extreme;
  if (risk.includes('ALTO') || risk === 'CON RIESGO') return CHART_COLORS.high;
  if (risk.includes('MEDIO')) return CHART_COLORS.medium;
  if (risk.includes('BAJO') || risk === 'SIN RIESGO') return CHART_COLORS.low;
  return CHART_COLORS.slate;
}

interface BarOptions {
  unit: string;
  mobile?: boolean;
  color?: string | ((label: string) => string);
  percent?: boolean;
  selected?: string;
}

export function labeledBars(items: LabelN[], options: BarOptions): EChartsCoreOption {
  const { unit, mobile, color = CHART_COLORS.blue, percent, selected } = options;
  const valueLabel = (value: number) =>
    Number(value).toLocaleString('es-PE', { maximumFractionDigits: percent ? 2 : 0 }) + (percent ? ' %' : '');
  return {
    animation: false,
    textStyle: { fontFamily: 'IBM Plex Sans, sans-serif', color: CHART_COLORS.navy },
    aria: { enabled: true },
    graphic: items.length ? [] : [{ type: 'text', left: 'center', top: 'middle', style: { text: 'Sin datos para mostrar', fill: CHART_COLORS.slate } }],
    grid: { left: 2, right: percent ? 52 : 44, top: 28, bottom: 6, containLabel: true },
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' }, valueFormatter: valueLabel },
    xAxis: {
      type: 'value', name: unit, nameLocation: 'start', nameGap: 12, minInterval: percent ? 0 : 1, max: percent ? 100 : undefined,
      nameTextStyle: { color: CHART_COLORS.slate, align: 'left', verticalAlign: 'bottom' },
      axisLabel: { color: CHART_COLORS.slate, hideOverlap: true, formatter: valueLabel },
      splitLine: { lineStyle: { color: '#e6edf4' } },
    },
    yAxis: {
      type: 'category', inverse: true, data: items.map((item) => item.label),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { interval: 0, overflow: 'break', width: mobile ? 105 : 145, lineHeight: 13, color: CHART_COLORS.navy },
    },
    series: [{
      name: unit, type: 'bar', barMaxWidth: 22,
      data: items.map((item) => ({
        name: item.label, value: item.n,
        itemStyle: {
          color: typeof color === 'function' ? color(item.label) : color,
          borderRadius: [0, 4, 4, 0],
          opacity: selected && selected !== item.label ? .4 : 1,
        },
      })),
      label: {
        show: true, position: 'right', color: CHART_COLORS.navy,
        formatter: ({ value }: { value: number }) => valueLabel(value),
      },
    }],
  };
}
