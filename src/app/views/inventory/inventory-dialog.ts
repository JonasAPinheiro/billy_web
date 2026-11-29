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
        <div class="inventory-dialog-scroll">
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
        </div>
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
    /* Moldura: não rola; a área interna rola afastada da borda (igual ao layout principal) */
    .inventory-dialog {
      display: flex;
      flex-direction: column;
      width: min(100%, 46rem);
      max-height: calc(100dvh - 2rem);
      overflow: hidden;
      padding: .75rem;
      border-radius: 1.25rem;
    }
    .inventory-dialog-scroll {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding: clamp(.25rem, calc(4vw - .75rem), 1.25rem);
      scrollbar-width: thin;
      scrollbar-color: rgba(63, 142, 191, .45) transparent;
    }
    .inventory-dialog-scroll::-webkit-scrollbar {
      width: .7rem;
    }
    .inventory-dialog-scroll::-webkit-scrollbar-track {
      background: transparent;
    }
    .inventory-dialog-scroll::-webkit-scrollbar-thumb {
      background: rgba(63, 142, 191, .4);
      background-clip: padding-box;
      border: .16rem solid transparent;
      border-radius: 999px;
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
