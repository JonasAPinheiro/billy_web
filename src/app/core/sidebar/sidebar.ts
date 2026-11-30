import { AfterViewInit, Component, DestroyRef, ElementRef, EventEmitter, HostListener, Output, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { AssistantService } from '../services/assistant';
import { AuthenticationService } from '../services/authentication';

/** Comprimento máximo do esmaecimento nas bordas do menu, em px. */
const FADE_MAX = 56;

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
})
export class Sidebar implements AfterViewInit {
  private readonly authentication = inject(AuthenticationService);
  private readonly assistant = inject(AssistantService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mobileViewport = typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 767.98px)')
    : undefined;

  private readonly isMobile = signal(this.mobileViewport?.matches ?? false);
  private readonly mobileCollapsed = signal(true);
  private desktopCollapsed = false;

  get isCollapsed(): boolean {
    return this.isMobile() ? this.mobileCollapsed() : this.desktopCollapsed;
  }
  isRegistrationsOpen = false;
  isAccountingBooksOpen = false;
  isReportsOpen = false;
  isAssetsOpen = false;
  /** Signals: o app roda sem zone.js, então campos comuns alterados fora de eventos não atualizam a tela. */
  readonly canScrollUp = signal(false);
  readonly canScrollDown = signal(false);
  /** Tamanho do esmaecimento nas bordas (px): cresce com o conteúdo escondido, até FADE_MAX. */
  readonly fadeTop = signal(0);
  readonly fadeBottom = signal(0);

  @Output() collapsedChange = new EventEmitter<boolean>();
  @Output() newTransactionRequested = new EventEmitter<void>();
  @ViewChild('sidebarContent') private sidebarContent?: ElementRef<HTMLElement>;

  constructor() {
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => {
      if (this.isMobile() && !this.isCollapsed) this.toggleSidebar();
    });
  }

  ngAfterViewInit(): void {
    this.observeSidebarSize();
    this.scheduleScrollIndicatorUpdate();
  }

  toggleSidebar(): void {
    const collapsed = !this.isCollapsed;
    if (this.isMobile()) {
      this.mobileCollapsed.set(collapsed);
    } else {
      this.desktopCollapsed = collapsed;
      this.collapsedChange.emit(collapsed);
    }

    if (collapsed) {
      this.isRegistrationsOpen = false;
      this.isAccountingBooksOpen = false;
      this.isReportsOpen = false;
      this.isAssetsOpen = false;
    }

    this.scheduleScrollIndicatorUpdate();
  }

  toggleRegistrations(): void {
    this.isRegistrationsOpen = !this.isRegistrationsOpen;

    if (this.isRegistrationsOpen) {
      this.isAccountingBooksOpen = false;
      this.isReportsOpen = false;
      this.isAssetsOpen = false;
      this.expandSidebar();
    }

    this.scheduleScrollIndicatorUpdate();
  }

  toggleAccountingBooks(): void {
    this.isAccountingBooksOpen = !this.isAccountingBooksOpen;

    if (this.isAccountingBooksOpen) {
      this.isRegistrationsOpen = false;
      this.isReportsOpen = false;
      this.isAssetsOpen = false;
      this.expandSidebar();
    }

    this.scheduleScrollIndicatorUpdate();
  }

  toggleReports(): void {
    this.isReportsOpen = !this.isReportsOpen;

    if (this.isReportsOpen) {
      this.isRegistrationsOpen = false;
      this.isAccountingBooksOpen = false;
      this.isAssetsOpen = false;
      this.expandSidebar();
    }

    this.scheduleScrollIndicatorUpdate();
  }

  toggleAssets(): void {
    this.isAssetsOpen = !this.isAssetsOpen;

    if (this.isAssetsOpen) {
      this.isRegistrationsOpen = false;
      this.isAccountingBooksOpen = false;
      this.isReportsOpen = false;
      this.expandSidebar();
    }

    this.scheduleScrollIndicatorUpdate();
  }

  requestNewTransaction(): void {
    if (this.isMobile() && !this.isCollapsed) this.toggleSidebar();
    this.newTransactionRequested.emit();
  }

  logout(): void {
    this.assistant.clear();
    this.authentication.logout();
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  onSidebarScroll(event: Event): void {
    this.updateScrollIndicators(event.target as HTMLElement);
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.isMobile.set(this.mobileViewport?.matches ?? false);
    this.scheduleScrollIndicatorUpdate();
  }

  private expandSidebar(): void {
    if (this.isCollapsed) this.toggleSidebar();
  }

  private scheduleScrollIndicatorUpdate(): void {
    // Mede de novo depois das animações do menu (até .7s); o ResizeObserver cobre o meio do caminho.
    window.setTimeout(() => this.updateScrollIndicators(), 750);
  }

  /** Recalcula os avisos sempre que o menu ou o conteúdo dele muda de tamanho (abrir grupos, recolher, redimensionar). */
  private observeSidebarSize(): void {
    const element = this.sidebarContent?.nativeElement;
    if (!element || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => this.updateScrollIndicators());
    observer.observe(element);
    for (const child of Array.from(element.children)) observer.observe(child);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  private updateScrollIndicators(element = this.sidebarContent?.nativeElement): void {
    if (!element) {
      return;
    }

    // Compara o conteúdo de verdade (primeiro e último bloco do menu) com a área visível,
    // ignorando o espaçamento interno: espaço vazio escondido não precisa de aviso.
    const first = element.firstElementChild;
    const last = element.lastElementChild;
    if (!first || !last) return;

    const box = element.getBoundingClientRect();
    const visibleTop = box.top + element.clientTop;
    const visibleBottom = visibleTop + element.clientHeight;
    const hiddenAbove = visibleTop - first.getBoundingClientRect().top;
    const hiddenBelow = last.getBoundingClientRect().bottom - visibleBottom;

    this.canScrollUp.set(hiddenAbove > 2);
    this.canScrollDown.set(hiddenBelow > 2);
    // O esmaecimento diminui conforme se rola até a borda, revelando o conteúdo aos poucos.
    this.fadeTop.set(Math.round(Math.min(FADE_MAX, Math.max(0, hiddenAbove))));
    this.fadeBottom.set(Math.round(Math.min(FADE_MAX, Math.max(0, hiddenBelow))));
  }
}
