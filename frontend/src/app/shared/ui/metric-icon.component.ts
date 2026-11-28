import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-metric-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<span class="material-symbols-outlined metric-icon" aria-hidden="true">{{ name() }}</span>',
})
export class MetricIconComponent {
  readonly name = input.required<string>();
}
