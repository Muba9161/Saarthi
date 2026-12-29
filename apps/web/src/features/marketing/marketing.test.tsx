import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LANGUAGE_CATALOGUE } from '@saarthi/shared';
import { ThemeProvider } from '@/features/theme/theme-context';
import { ROLE_SHOWCASE } from './feature-catalogue';
import { RoleShowcaseSection } from './role-showcase';
import { WordsReveal } from './motion-extras';
import { DriverAppSection } from './driver-app/driver-app-section';
import { DRIVER_APP_MOMENTS } from './driver-app/moments';
import { AppDownloadLinks } from './app-downloads/app-download-links';
import { SAARTHI_IN_SCRIPT } from './brush-name/saarthi-in-script';
import { INK_ART } from './brush-name/ink-art.generated';
import { erasedIn, planInk, reverseBeat } from '@/components/ink/ink-timeline';

/**
 * The public site drifts from the product silently — a capability ships and
 * nobody updates the copy, or one is withdrawn and the page keeps selling it.
 * These tests hold the parts generated from shared data to that data.
 */

function renderWithProviders(ui: React.ReactElement) {
  // A fresh client per render, so one test's cached answer is not the next's.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('role showcase', () => {
  const panel = () => screen.getByRole('region', { name: 'Selected account type' });

  it('opens on the first role and lists its real navigation destinations', () => {
    renderWithProviders(<RoleShowcaseSection />);

    const first = ROLE_SHOWCASE[0];
    expect(first, 'no roles are configured').toBeDefined();
    if (!first) return;

    for (const section of first.navigation) {
      for (const item of section.items) {
        expect(
          within(panel()).getAllByText(item.label).length,
          `${first.label} is missing "${item.label}"`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it('offers a step for every kind of account the product supports', () => {
    renderWithProviders(<RoleShowcaseSection />);

    const rail = screen.getByRole('navigation', { name: 'Account types' });
    for (const role of ROLE_SHOWCASE) {
      expect(
        within(rail).getByRole('button', { name: new RegExp(role.label) }),
      ).toBeInTheDocument();
    }
  });

  it('does not show the platform admin', () => {
    renderWithProviders(<RoleShowcaseSection />);
    expect(screen.queryByText('Platform admin')).toBeNull();
  });

  it('steps forward to the next role', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RoleShowcaseSection />);

    const second = ROLE_SHOWCASE[1];
    expect(second, 'there is no second role').toBeDefined();
    if (!second) return;

    await user.click(screen.getByRole('button', { name: `Next: ${second.label}` }));

    // The quote is rendered with typographic quotes around it, so match on the
    // sentence rather than on exact node text.
    expect(within(panel()).getByText(second.quote, { exact: false })).toBeInTheDocument();
    const firstItem = second.navigation[0]?.items[0];
    if (firstItem) {
      expect(within(panel()).getAllByText(firstItem.label).length).toBeGreaterThan(0);
    }
  });

  it('jumps straight to a role chosen on the rail', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RoleShowcaseSection />);

    const driver = ROLE_SHOWCASE.find((role) => role.id === 'driver');
    expect(driver, 'the driver role has gone').toBeDefined();
    if (!driver) return;

    const rail = screen.getByRole('navigation', { name: 'Account types' });
    await user.click(within(rail).getByRole('button', { name: new RegExp(driver.label) }));

    expect(within(panel()).getByText(driver.quote, { exact: false })).toBeInTheDocument();
  });
});

describe('animated headings', () => {
  it('leaves the line breaker somewhere to break', () => {
    /*
     * The regression this exists for.
     *
     * Each word is wrapped in an `inline-block` so its own overflow can clip
     * the slide-up. Adjacent inline-blocks with no text node between them give
     * the line breaker nowhere to break, so a heading becomes one unbreakable
     * line — and because the document clips horizontal overflow rather than
     * scrolling it, that does not just look wrong on a phone, it cuts off
     * every section beside it.
     *
     * jsdom has no line breaker, so the property under test is structural:
     * there must be a whitespace text node between consecutive words.
     */
    render(<WordsReveal text="one two three four" />);

    const heading = screen.getByRole('heading');
    const spaces = Array.from(heading.childNodes).filter(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent === ' ',
    );

    expect(spaces).toHaveLength(3);
    expect(heading).toHaveTextContent('one two three four');
  });
});

describe('brand band', () => {
  /*
   * The band writes "Saarthi" out in each catalogue's own script. Nothing at
   * runtime notices a missing one — the rotation falls back to the Latin
   * spelling — so without this, adding a new language would quietly show
   * English to its speakers on the one part of the page whose entire point is
   * that it does not.
   */
  it('writes the name in every language the product offers', () => {
    for (const language of LANGUAGE_CATALOGUE) {
      expect(
        SAARTHI_IN_SCRIPT[language.code],
        `${language.code} (${language.english}) has no rendering of "Saarthi"`,
      ).toBeTruthy();
    }
  });

  it('renders each one in its own script, not transliterated to Latin', () => {
    // English aside, a rendering still in ASCII means the entry was stubbed
    // with the Latin spelling and never actually translated.
    for (const language of LANGUAGE_CATALOGUE) {
      if (language.code === 'en-IN') continue;
      expect(
        /^[\x20-\x7E]+$/.test(SAARTHI_IN_SCRIPT[language.code] ?? ''),
        `${language.code} (${language.english}) is still the Latin spelling`,
      ).toBe(false);
    }
  });

  it('has brush outlines for every spelling', () => {
    // The outlines are generated, not written. A spelling added or corrected
    // without re-running the generator would otherwise fall back to plain text
    // for that one language, and nobody would notice.
    for (const [code, text] of Object.entries(SAARTHI_IN_SCRIPT)) {
      expect(
        INK_ART[text]?.glyphs.length,
        `${code} "${text}" has no art - run node tools/generate-ink-art.mjs`,
      ).toBeGreaterThan(0);
    }
  });

  it('writes every word in a steady, bounded rhythm', () => {
    for (const [text, art] of Object.entries(INK_ART)) {
      const plan = planInk(art);
      const strokes = plan.glyphs.flatMap((glyph) => glyph.strokes);

      // Strokes begin in writing order, each after the one before it.
      for (let i = 1; i < strokes.length; i += 1) {
        expect(strokes[i]!.delay, text).toBeGreaterThan(strokes[i - 1]!.delay);
      }
      // No word is rushed or left to drag, whatever its script.
      expect(plan.written, text).toBeGreaterThan(1.5);
      expect(plan.written, text).toBeLessThan(4);
    }
  });

  it('un-writes a word as the writing played backwards', () => {
    const plan = planInk(INK_ART['Saarthi']!);
    const strokes = plan.glyphs.flatMap((glyph) => glyph.strokes);
    const first = reverseBeat(plan, strokes[0]!);
    const last = reverseBeat(plan, strokes[strokes.length - 1]!);

    // The last stroke written is the first to lift, and the first stroke
    // written finishes lifting no later than the erase does.
    expect(last.delay).toBeLessThan(first.delay);
    expect(first.delay + first.duration).toBeLessThanOrEqual(erasedIn(plan) + 1e-9);
  });
});

describe('driver app band', () => {
  /** Answer the public driver-app lookup the way the API would. */
  function publishDriverApp(data: unknown) {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ success: true, data }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    );
  }

  beforeEach(() => publishDriverApp(null));
  afterEach(() => vi.unstubAllGlobals());

  it('lets anybody download the published app', async () => {
    publishDriverApp({
      versionName: '1.4.0',
      versionCode: 4,
      sizeBytes: 38_400_000,
      publishedAt: '2026-10-01T00:00:00.000Z',
    });
    renderWithProviders(<DriverAppSection />);

    const link = await screen.findByRole('link', { name: 'Download for Android' });
    expect(link.getAttribute('href')).toMatch(/\/api\/v1\/driver-app\/public\/download$/);
    expect(screen.getByText('Version 1.4.0 · 38 MB · Android 8 and later')).toBeInTheDocument();
  });

  it('offers no download until a build is published', async () => {
    renderWithProviders(<DriverAppSection />);

    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole('link', { name: 'Download for Android' })).not.toBeInTheDocument();
  });

  it('offers both apps in the mobile menu, and only the ones published', async () => {
    // The owner app is published, the driver app is not.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const owner = String(input).includes('/owner-app/public');
        const data = owner
          ? { versionName: '0.1.0', versionCode: 1, sizeBytes: 47_400_000, publishedAt: null }
          : null;
        return new Response(JSON.stringify({ success: true, data }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    renderWithProviders(<AppDownloadLinks />);

    // Each app goes by its own name.
    const link = await screen.findByRole('link', { name: /Download Vahak owner app/ });
    expect(link.getAttribute('href')).toMatch(/\/api\/v1\/owner-app\/public\/download$/);
    expect(within(link).getByText('For owners, customers and sellers · 47 MB')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Humsafar/ })).not.toBeInTheDocument();
  });

  it('offers the Vahak owner app beside the account types it serves', async () => {
    publishDriverApp({
      versionName: '0.1.0',
      versionCode: 1,
      sizeBytes: 15_712_318,
      publishedAt: null,
    });
    renderWithProviders(<RoleShowcaseSection />);

    const link = await screen.findByRole('link', { name: 'Download VorldX Saarthi' });
    expect(link.getAttribute('href')).toMatch(/\/api\/v1\/owner-app\/public\/download$/);
    expect(screen.getByText('Version 0.1.0 · 16 MB · Android 8 and later')).toBeInTheDocument();
  });

  it('draws no app block in the menu when nothing is published', async () => {
    const { container } = renderWithProviders(<AppDownloadLinks />);

    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('offers every moment of the shift as a tab', () => {
    renderWithProviders(<DriverAppSection />);

    const tabs = within(
      screen.getByRole('tablist', { name: "Moments in a driver's shift" }),
    ).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(
      DRIVER_APP_MOMENTS.map((moment, at) =>
        expect.stringContaining(`${String(at + 1).padStart(2, '0')}${moment.title}`),
      ),
    );
  });

  it('shows the screen of the moment the reader picks', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DriverAppSection />);

    const third = DRIVER_APP_MOMENTS[2];
    expect(third, 'there is no third moment').toBeDefined();
    if (!third) return;

    await user.click(screen.getByRole('tab', { name: new RegExp(third.title) }));

    expect(screen.getByRole('tab', { name: new RegExp(third.title) })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(within(screen.getByRole('tabpanel')).getByAltText(third.alt)).toBeInTheDocument();
  });

  it('only points at screens that ship with the site', () => {
    const publicDir = path.resolve(__dirname, '../../../public');
    for (const moment of DRIVER_APP_MOMENTS) {
      expect(existsSync(path.join(publicDir, moment.screen)), `${moment.screen} is missing`).toBe(
        true,
      );
    }
  });
});
