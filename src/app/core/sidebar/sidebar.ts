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

  @Output() collapsedChange = new EventEmitter<boolean>();
  @Output() newTransactionRequested = new EventEmitter<void>();

  toggleSidebar(): void {
    this.isCollapsed = !this.isCollapsed;

    if (this.isCollapsed) {
      this.isRegistrationsOpen = false;
    }

    this.collapsedChange.emit(this.isCollapsed);
  }

  toggleRegistrations(): void {
    this.isRegistrationsOpen = !this.isRegistrationsOpen;
  }

  requestNewTransaction(): void {
    this.newTransactionRequested.emit();
  }
}
