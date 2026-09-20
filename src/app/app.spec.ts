import '@angular/compiler';
import { describe, it, expect } from 'vitest';
import { App } from './app';

describe('App', () => {
  it('should define the App component class', () => {
    expect(App).toBeDefined();
  });
});
