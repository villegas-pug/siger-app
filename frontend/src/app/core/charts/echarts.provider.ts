// Registro de ECharts (solo los módulos usados). Se provee en las rutas con gráficos para que el motor no pese en el arranque.
import { Provider } from '@angular/core';
import { provideEchartsCore } from 'ngx-echarts';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, ScatterChart, EffectScatterChart, LinesChart, GaugeChart } from 'echarts/charts';
import { GeoComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent, ToolboxComponent, DataZoomComponent, VisualMapComponent, MarkLineComponent, MarkPointComponent } from 'echarts/components';
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers';
import { LegacyGridContainLabel } from 'echarts/features';

echarts.use([
  BarChart, LineChart, PieChart, ScatterChart, EffectScatterChart, LinesChart, GaugeChart,
  GeoComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent, ToolboxComponent, DataZoomComponent, VisualMapComponent,
  MarkLineComponent, MarkPointComponent, CanvasRenderer, SVGRenderer, LegacyGridContainLabel,
]);

export function provideSigerCharts(): Provider {
  return provideEchartsCore({ echarts });
}
