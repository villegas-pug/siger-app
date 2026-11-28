import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-operational-score',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (value(); as score) {
      <strong class="operational-score">{{ score }}</strong>
    } @else {
      <span class="operational-score-missing">Sin score</span>
    }
  `,
})
export class OperationalScoreComponent {
  // El resumen y la cobertura vigentes tratan el valor cero como ausencia de score.
  readonly value = input<number | null>();
}
