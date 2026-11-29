import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-inventory-dialog',
  template: `
    <div class="inventory-backdrop" (click)="close()" (keydown.escape)="close()">
      <section
        class="inventory-dialog card border-0 shadow-lg"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="title()"
        (click)="$event.stopPropagation()"
      >
        <header class="d-flex align-items-center justify-content-between gap-3 mb-4">
          <h2 class="h5 mb-0">{{ title() }}</h2>
          <button
            type="button"
            class="btn-close"
            aria-label="Fechar"
            [disabled]="busy()"
            (click)="close()"
          ></button>
        </header>
        <ng-content></ng-content>
      </section>
    </div>
  `,
  styles: `
    .inventory-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1050;
      display: grid;
      place-items: center;
      padding: 1rem;
      background: rgba(8, 53, 81, 0.28);
      backdrop-filter: blur(0.2rem);
    }
    .inventory-dialog {
      width: min(100%, 46rem);
      max-height: calc(100dvh - 2rem);
      overflow-y: auto;
      padding: clamp(1rem, 4vw, 2rem);
      border-radius: 1.25rem;
    }
  `,
})
export class InventoryDialog {
  readonly title = input.required<string>();
  readonly busy = input(false);
  readonly closed = output<void>();

  close(): void {
    if (!this.busy()) {
      this.closed.emit();
    }
  }
}
