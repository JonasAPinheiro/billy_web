import { Component, EventEmitter, Output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
})
export class Sidebar {
  isCollapsed = false;
  isRegistrationsOpen = false;
  isAccountingBooksOpen = false;

  @Output() collapsedChange = new EventEmitter<boolean>();
  @Output() newTransactionRequested = new EventEmitter<void>();

  toggleSidebar(): void {
    this.isCollapsed = !this.isCollapsed;

    if (this.isCollapsed) {
      this.isRegistrationsOpen = false;
      this.isAccountingBooksOpen = false;
    }

    this.collapsedChange.emit(this.isCollapsed);
  }

  toggleRegistrations(): void {
    this.isRegistrationsOpen = !this.isRegistrationsOpen;
  }

  toggleAccountingBooks(): void {
    this.isAccountingBooksOpen = !this.isAccountingBooksOpen;
  }

  requestNewTransaction(): void {
    this.newTransactionRequested.emit();
  }
}
