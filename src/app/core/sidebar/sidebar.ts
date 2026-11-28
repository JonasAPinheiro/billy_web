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

  @Output() collapsedChange = new EventEmitter<boolean>();
  @Output() newTransactionRequested = new EventEmitter<void>();

  toggleSidebar(): void {
    this.isCollapsed = !this.isCollapsed;
    this.collapsedChange.emit(this.isCollapsed);
  }

  requestNewTransaction(): void {
    this.newTransactionRequested.emit();
  }
}
