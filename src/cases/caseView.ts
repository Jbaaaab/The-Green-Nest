import '@fontsource/epilogue/latin-300.css';
import '../styles/cases.css';
import { caseId, onPage, page } from '../router';
import { Lightbox, type CasePage } from './casePage';
import { caseScroll } from './caseScroll';
import { buildFormulaOne } from './formulaOne';
import { buildLongtemps } from './longtemps';
import { NdaPage } from './nda';
import { buildTakeCare } from './takeCare';

/** Ce que la vue demande à une page : la page NDA n'est pas une page case à scroller. */
type Page = { readonly root: HTMLElement; open(): void; close(): void };

/**
 * Pages case (/projects/formula-one, /projects/longtemps, /projects/take-care ; src/router.ts) : un gabarit commun
 * (src/cases/casePage.ts), chaque page construite à sa première ouverture. Plus la page NDA (/projects/nda,
 * src/cases/nda.ts), sans scroll. Header, dock, musique et curseur continuent.
 */
export class CaseView {
  private root = document.createElement('section');
  private pages = new Map<string, Page>();
  private current: Page | null = null;
  private lightbox: Lightbox;

  constructor(parent: HTMLElement) {
    this.root.className = 'case';
    parent.append(this.root);
    this.lightbox = new Lightbox(parent);
    onPage((p) => (p === 'case' ? this.open(caseId) : this.close()));
    if (import.meta.env.DEV) Object.assign(window, { __case: caseScroll }); // pour les tests
    if (page === 'case') this.open(caseId);
  }

  private build(id: string): CasePage | NdaPage | null {
    if (id === 'formula-one') return buildFormulaOne();
    if (id === 'longtemps') return buildLongtemps(this.lightbox);
    if (id === 'take-care') return buildTakeCare();
    if (id === 'nda') return new NdaPage();
    return null;
  }

  private open(id: string | null): void {
    if (!id) return;
    let next = this.pages.get(id) ?? null;
    if (!next) {
      next = this.build(id);
      if (!next) return;
      this.pages.set(id, next);
      this.root.append(next.root);
    }
    if (next !== this.current) this.current?.close();
    this.current = next;
    next.open();
  }

  private close(): void {
    this.lightbox.close();
    this.current?.close();
    this.current = null;
  }
}
