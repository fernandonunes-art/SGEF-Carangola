import '@angular/compiler';
import { describe, it, expect } from 'vitest';
import { App } from './app';

describe('App Component', () => {
  it('deve instanciar a classe raiz do aplicativo SGEF', () => {
    expect(App).toBeDefined();
  });
});
