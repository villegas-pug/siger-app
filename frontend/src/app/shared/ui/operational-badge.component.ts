import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BadgeKind, badgeAppearance } from './operational-appearance';

@Component({
  selector: 'app-operational-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let badge = appearance();
    <span class="pill operational-badge {{ badge.tone }}">
      <span class="material-symbols-outlined" aria-hidden="true">{{ badge.icon }}</span>
      {{ badge.label }}
    </span>
  `,
})
export class OperationalBadgeComponent {
  readonly kind = input.required<BadgeKind>();
  readonly value = input<string | null>();
  readonly label = input<string>();
  protected readonly appearance = computed(() => badgeAppearance(this.kind(), this.value(), this.label()));
}
