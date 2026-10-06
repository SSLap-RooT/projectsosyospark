import type { Interest } from '@sosyospark/contracts';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminInterestsPanel } from './admin-interests-panel';
import { interestCopy, interestError, surveyInternalSlug } from './admin-interests-copy';
import {
  hikingInterest,
  natureCategory,
  surveyOption,
  surveyQuestion,
  usedInterest,
} from './admin-interests.test-fixtures';
import { AdminSurveyPage } from './survey-pages';
import { SurveyApiError } from './survey-api';

// Exercise the current workspace Dialog source without rebuilding package output.
vi.mock('@sosyospark/ui', () => import('../../../../../packages/ui/src/index'));

// Exercise the real API client and shared schemas; mock only the network.
const network = vi.fn<typeof fetch>();
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const failure = (code: string, status: number) =>
  response({ code, message: `Internal ${code}`, requestId: 'interest-test' }, status);
const t = interestCopy.tr;
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Harness({ initial = [hikingInterest, usedInterest] }: { initial?: Interest[] }) {
  const [items, setItems] = useState(initial);
  return (
    <AdminInterestsPanel
      locale="tr"
      items={items}
      categories={[natureCategory]}
      onChange={setItems}
    />
  );
}
async function edit(name = hikingInterest.name) {
  fireEvent.click(screen.getByRole('button', { name: `${t.edit}: ${name}` }));
  return within(await screen.findByRole('dialog', { name: t.editTitle }));
}
function expectRequest(method: string, body?: unknown) {
  expect(network).toHaveBeenCalledOnce();
  const [url, init] = network.mock.calls[0]!;
  expect(url).toBe(
    method === 'POST'
      ? '/api/v1/admin/survey/interests'
      : `/api/v1/admin/survey/interests/${hikingInterest.publicId}`,
  );
  expect(init).toMatchObject({ method, credentials: 'include' });
  if (body) expect(JSON.parse(String(init?.body))).toEqual(body);
  else expect(init?.body).toBeUndefined();
}

describe('administrator interest management', () => {
  it('shows readable names, categories, usage and searchable results, never technical slugs', () => {
    render(<Harness />);
    expect(screen.getByText(hikingInterest.name)).toBeInTheDocument();
    expect(document.body).toHaveTextContent(natureCategory.name);
    expect(document.body).toHaveTextContent(
      'Cevap bağlantısı: 1 · Kullanıcı puanı: 2 · Öneri bağlantısı: 3',
    );
    expect(document.body).not.toHaveTextContent(hikingInterest.slug);
    expect(document.querySelector('[name="slug"]')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'BİSİKLET' } });
    expect(screen.queryByText(hikingInterest.name)).not.toBeInTheDocument();
    expect(screen.getByText(usedInterest.name)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bulunamaz' } });
    expect(screen.getByText(t.noResults)).toBeInTheDocument();
  });

  it('creates with a derived slug and canonical category UUID', async () => {
    render(<Harness initial={[]} />);
    fireEvent.click(screen.getByRole('button', { name: t.add }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText(t.name), { target: { value: '  Doğa Yürüyüşü  ' } });
    network.mockResolvedValueOnce(response({ interests: [hikingInterest] }));
    fireEvent.click(dialog.getByRole('button', { name: t.save }));
    await screen.findByText(t.saved);
    expectRequest('POST', {
      name: 'Doğa Yürüyüşü',
      position: 0,
      categoryPublicId: natureCategory.publicId,
      slug: 'doga-yuruyusu',
    });
  });

  it('cancels editing without saving and restores focus', async () => {
    render(<Harness />);
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: `${t.edit}: ${hikingInterest.name}` });
    await user.click(trigger);
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText(t.name), { target: { value: 'Kaydedilmedi' } });
    await user.click(dialog.getByRole('button', { name: t.cancel }));
    expect(network).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.getByText(hikingInterest.name)).toBeInTheDocument();
  });

  it('renames without sending slug, UUID or category changes', async () => {
    render(<Harness />);
    const dialog = await edit();
    expect(dialog.queryByRole('combobox')).not.toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(t.name), { target: { value: 'Açık Hava' } });
    fireEvent.change(dialog.getByLabelText(t.position), { target: { value: '5' } });
    network.mockResolvedValueOnce(
      response({
        interests: [{ ...hikingInterest, name: 'Açık Hava', position: 5 }, usedInterest],
      }),
    );
    fireEvent.click(dialog.getByRole('button', { name: t.save }));
    await screen.findByText(t.saved);
    expectRequest('PATCH', { name: 'Açık Hava', position: 5 });
    expect(screen.getByText('Açık Hava')).toBeInTheDocument();
  });

  it.each([
    ['name', ' ', t.invalidName],
    ['position', '-1', t.invalidPosition],
    ['position', '1.5', t.invalidPosition],
  ])('validates %s=%s before making requests', async (field, value, message) => {
    render(<Harness />);
    const dialog = await edit();
    const input = dialog.getByLabelText(field === 'name' ? t.name : t.position);
    fireEvent.change(input, { target: { value } });
    fireEvent.click(dialog.getByRole('button', { name: t.save }));
    expect(dialog.getByRole('alert')).toHaveTextContent(message);
    expect(input).toHaveFocus();
    expect(network).not.toHaveBeenCalled();
  });

  it('requires delete confirmation, supports cancel, then removes only after success', async () => {
    // Focus must follow the close lifecycle, not a scheduled animation frame.
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(() => 0);
    render(<Harness />);
    const remove = () =>
      fireEvent.click(screen.getByRole('button', { name: `${t.remove}: ${hikingInterest.name}` }));
    remove();
    let dialog = within(await screen.findByRole('dialog', { name: t.deleteTitle }));
    expect(dialog.getByText(new RegExp(t.deleteHelp))).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: t.cancel }));
    expect(network).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: `${t.remove}: ${hikingInterest.name}` }),
      ).toHaveFocus(),
    );
    remove();
    dialog = within(await screen.findByRole('dialog', { name: t.deleteTitle }));
    network.mockResolvedValueOnce(response({ interests: [usedInterest] }));
    fireEvent.click(dialog.getByRole('button', { name: t.confirmDelete }));
    await screen.findByText(t.deleted);
    expectRequest('DELETE');
    expect(screen.queryByText(hikingInterest.name)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveFocus());
  });

  it('disables deletion of used records but still permits editing and deactivation', () => {
    render(<Harness />);
    expect(
      screen.getByRole('button', { name: `${t.remove}: ${usedInterest.name}` }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: `${t.edit}: ${usedInterest.name}` })).toBeEnabled();
    expect(
      screen.getByRole('button', { name: `${t.deactivate}: ${usedInterest.name}` }),
    ).toBeEnabled();
    expect(screen.getByText(t.inUse)).toBeInTheDocument();
  });

  it('keeps the record and shows readable 409 when usage changed after loading', async () => {
    render(<Harness initial={[hikingInterest]} />);
    fireEvent.click(screen.getByRole('button', { name: `${t.remove}: ${hikingInterest.name}` }));
    const dialog = within(await screen.findByRole('dialog'));
    network.mockResolvedValueOnce(failure('SURVEY_INTEREST_IN_USE', 409));
    fireEvent.click(dialog.getByRole('button', { name: t.confirmDelete }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(t.inUse);
    expect(document.body).not.toHaveTextContent('Internal');
    expect(screen.getByText(hikingInterest.name)).toBeInTheDocument();
  });

  it('confirms deactivation and reactivates with active-only payloads', async () => {
    render(<Harness initial={[hikingInterest]} />);
    fireEvent.click(
      screen.getByRole('button', { name: `${t.deactivate}: ${hikingInterest.name}` }),
    );
    const dialog = within(await screen.findByRole('dialog', { name: t.deactivateTitle }));
    expect(network).not.toHaveBeenCalled();
    network.mockResolvedValueOnce(response({ interests: [{ ...hikingInterest, active: false }] }));
    fireEvent.click(dialog.getByRole('button', { name: t.deactivate }));
    await screen.findByText(t.statusSaved);
    expectRequest('PATCH', { active: false });
    network.mockClear();
    network.mockResolvedValueOnce(response({ interests: [hikingInterest] }));
    fireEvent.click(screen.getByRole('button', { name: `${t.activate}: ${hikingInterest.name}` }));
    await screen.findByText(t.active);
    expectRequest('PATCH', { active: true });
  });

  it('prevents duplicate submissions while a save is pending', async () => {
    render(<Harness />);
    const dialog = await edit();
    let finish!: (value: Response) => void;
    network.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const form = dialog.getByRole('button', { name: t.save }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(network).toHaveBeenCalledOnce();
    expect(dialog.getByRole('button', { name: t.busy })).toBeDisabled();
    finish(response({ interests: [hikingInterest] }));
    await screen.findByText(t.saved);
  });

  it.each([
    ['SURVEY_INTEREST_EXISTS', 409, t.duplicate],
    ['ADMIN_FORBIDDEN', 403, t.forbidden],
    ['SURVEY_INTEREST_UNKNOWN', 404, t.missing],
    ['SURVEY_SENSITIVE_TAXONOMY', 400, t.sensitive],
  ])('translates %s without exposing server messages', (code, status, message) => {
    expect(
      interestError('tr', new SurveyApiError(Number(status), 'Internal detail', String(code))),
    ).toBe(message);
  });

  it.each(['tr', 'en', 'de'] as const)('explains duplicate questions in %s', (locale) => {
    expect(
      interestError(locale, new SurveyApiError(409, 'Internal detail', 'SURVEY_QUESTION_EXISTS')),
    ).toBe(interestCopy[locale].duplicateQuestion);
  });

  it('retains the sensitive-name slug and bounds long generated identifiers', () => {
    expect(surveyInternalSlug('Doğa Yürüyüşü')).toBe('doga-yuruyusu');
    expect(surveyInternalSlug('Political')).toBe('political');
    expect(surveyInternalSlug('a '.repeat(120)).length).toBeLessThanOrEqual(80);
  });
});

describe('interest page integration', () => {
  function pageNetwork() {
    network.mockImplementation(async (url, init) => {
      if (init?.method === 'PATCH')
        return response({ interests: [{ ...usedInterest, name: 'Yeni Ad' }] });
      if (String(url).endsWith('/categories')) return response({ categories: [natureCategory] });
      if (String(url).endsWith('/interests')) return response({ interests: [usedInterest] });
      if (String(url).endsWith('/questions')) return response({ questions: [surveyQuestion] });
      return response({ options: [surveyOption] });
    });
  }

  it('keeps each list on its own tab and synchronizes renamed mapping labels', async () => {
    pageNetwork();
    render(<AdminSurveyPage locale="tr" />);
    await screen.findByRole('button', { name: `${t.edit}: ${usedInterest.name}` });
    // Kategoriler, sorular ve seçenekler aynı sayfaya yığılmaz; her biri kendi
    // sekmesinde durur ve varsayılan sekme ilgi alanlarıdır.
    const optionsTab = screen.getByRole('button', { name: /^Cevap seçenekleri/ });
    expect(optionsTab).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('Bisiklet · 3/5')).not.toBeInTheDocument();
    expect(document.querySelector('[name="slug"]')).toBeNull();
    const dialog = await edit(usedInterest.name);
    fireEvent.change(dialog.getByLabelText(t.name), { target: { value: 'Yeni Ad' } });
    fireEvent.click(dialog.getByRole('button', { name: t.save }));
    await screen.findByText(t.saved);
    fireEvent.click(optionsTab);
    expect(optionsTab).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Yeni Ad · 3/5')).toBeInTheDocument();
    expect(screen.queryByText('Bisiklet · 3/5')).not.toBeInTheDocument();
    expect(
      network.mock.calls
        .filter(([, init]) => !init?.method)
        .every(([, init]) => init?.cache === 'no-store'),
    ).toBe(true);
  });

  it('explains duplicate question creation while keeping the existing question visible', async () => {
    pageNetwork();
    render(<AdminSurveyPage locale="tr" />);
    await screen.findByRole('button', { name: `${t.edit}: ${usedInterest.name}` });
    fireEvent.click(screen.getByRole('button', { name: /^Sosyal Profil Soruları/ }));
    const form = screen.getByRole('button', { name: 'Soru ekle' }).closest('form')!;
    fireEvent.change(within(form).getByLabelText('Soru'), {
      target: { value: surveyQuestion.prompt },
    });
    network.mockResolvedValueOnce(failure('SURVEY_QUESTION_EXISTS', 409));
    fireEvent.submit(form);
    await screen.findByText(t.duplicateQuestion);
    expect(within(form).getByRole('textbox', { name: 'Soru' })).toHaveValue(surveyQuestion.prompt);
    expect(screen.getAllByDisplayValue(surveyQuestion.prompt)).toHaveLength(2);
    expect(document.body).not.toHaveTextContent('Internal SURVEY_QUESTION_EXISTS');
    const writes = network.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(writes).toHaveLength(1);
    expect(writes[0]?.[0]).toBe('/api/v1/admin/survey/questions');
  });

  it.each([
    { tab: /^İlgi kategorileri/, button: 'Kategori ekle', field: 'Ad', value: 'Kültür ve sanat' },
    {
      tab: /^Sosyal Profil Soruları/,
      button: 'Soru ekle',
      field: 'Soru',
      value: 'Hangi kültür etkinliklerine katılmayı seversiniz?',
    },
    { tab: /^Cevap seçenekleri/, button: 'Ekle', field: 'Seçenek', value: 'Kitap buluşmaları' },
  ])('preserves the $field draft on failure and resets after a successful retry', async (item) => {
    pageNetwork();
    render(<AdminSurveyPage locale="tr" />);
    await screen.findByRole('button', { name: `${t.edit}: ${usedInterest.name}` });
    fireEvent.click(screen.getByRole('button', { name: item.tab }));
    const form = screen.getByRole('button', { name: item.button }).closest('form')!;
    const field = within(form).getByRole('textbox', { name: item.field });
    fireEvent.change(field, { target: { value: item.value } });
    network.mockRejectedValueOnce(new Error('Network offline'));
    fireEvent.submit(form);
    await screen.findByText(t.error);
    expect(field).toHaveValue(item.value);

    fireEvent.submit(form);
    await waitFor(() => expect(field).toHaveValue(''));
    await waitFor(() => expect(screen.queryByText(t.error)).not.toBeInTheDocument());
    expect(network.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(2);
  });

  it('gives every list its own tab and accessible reorder controls', async () => {
    pageNetwork();
    render(<AdminSurveyPage locale="tr" />);
    await screen.findByRole('button', { name: `${t.edit}: ${usedInterest.name}` });

    fireEvent.click(screen.getByRole('button', { name: /^İlgi kategorileri/ }));
    expect(screen.getByText(natureCategory.name)).toBeInTheDocument();
    // Ok glifi yerine gerçek düğme: ekran okuyucu hangi kaydı taşıdığını bilir.
    expect(
      screen.getByRole('button', { name: `${t.moveUp}: ${natureCategory.name}` }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: `${t.moveDown}: ${natureCategory.name}` }),
    ).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: `${t.edit}: ${usedInterest.name}` }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Sosyal Profil Soruları/ }));
    expect(screen.getByDisplayValue(surveyQuestion.prompt)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Cevap seçenekleri/ }));
    expect(screen.getByDisplayValue(surveyOption.label)).toBeInTheDocument();
  });

  it('hides management controls on forbidden responses', async () => {
    network.mockImplementation(async () => failure('ADMIN_FORBIDDEN', 403));
    render(<AdminSurveyPage locale="tr" />);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: t.add })).not.toBeInTheDocument(),
    );
    // Sekme çubuğu da yönetim yüzeyidir; yetkisiz kullanıcıya görünmez.
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('offers retry after a load failure', async () => {
    network.mockImplementation(async () => {
      throw new Error('Network offline');
    });
    render(<AdminSurveyPage locale="tr" />);
    await screen.findByRole('button', { name: t.retry });
    pageNetwork();
    fireEvent.click(screen.getByRole('button', { name: t.retry }));
    await screen.findByRole('button', { name: `${t.edit}: ${usedInterest.name}` });
    expect(screen.queryByRole('button', { name: t.retry })).not.toBeInTheDocument();
  });
});
