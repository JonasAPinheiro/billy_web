import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Output, ViewChild, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthenticationService } from '../services/authentication';

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
})
export class Sidebar implements AfterViewInit {
  private readonly authentication = inject(AuthenticationService);
  private readonly router = inject(Router);

  isCollapsed = false;
  isRegistrationsOpen = false;
  isAccountingBooksOpen = false;
  isReportsOpen = false;
  isAssetsOpen = false;
  canScrollUp = false;
  canScrollDown = false;

  @Output() collapsedChange = new EventEmitter<boolean>();
  @Output() newTransactionRequested = new EventEmitter<void>();
  @ViewChild('sidebarContent') private sidebarContent?: ElementRef<HTMLElement>;

  ngAfterViewInit(): void {
    this.scheduleScrollIndicatorUpdate();
  }

  toggleSidebar(): void {
    this.isCollapsed = !this.isCollapsed;

    if (this.isCollapsed) {
      this.isRegistrationsOpen = false;
      this.isAccountingBooksOpen = false;
      this.isReportsOpen = false;
      this.isAssetsOpen = false;
    }

    this.collapsedChange.emit(this.isCollapsed);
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
    this.newTransactionRequested.emit();
  }

  logout(): void {
    this.authentication.logout();
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  onSidebarScroll(event: Event): void {
    this.updateScrollIndicators(event.target as HTMLElement);
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.scheduleScrollIndicatorUpdate();
  }

  private expandSidebar(): void {
    if (!this.isCollapsed) {
      return;
    }

    this.isCollapsed = false;
    this.collapsedChange.emit(false);
  }

  private scheduleScrollIndicatorUpdate(): void {
    window.setTimeout(() => this.updateScrollIndicators(), 400);
  }

  private updateScrollIndicators(element = this.sidebarContent?.nativeElement): void {
    if (!element) {
      return;
    }

    this.canScrollUp = element.scrollTop > 2;
    this.canScrollDown = element.scrollTop + element.clientHeight < element.scrollHeight - 2;
  }
}
