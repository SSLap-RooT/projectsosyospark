import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  GroupInterestFields,
  readGroupInterests,
  readAdminGroupInterests,
} from './group-interest-fields';

vi.mock('../survey/survey-api', () => ({
  fetchMemberInterests: async () => [
    {
      publicId: 'walking',
      slug: 'walking',
      name: 'Yürüyüş',
      categoryPublicId: 'outdoors',
      categoryName: 'Doğa',
      selected: false,
    },
    {
      publicId: 'camping',
      slug: 'camping',
      name: 'Kamp',
      categoryPublicId: 'outdoors',
      categoryName: 'Doğa',
      selected: false,
    },
    {
      publicId: 'music',
      slug: 'music',
      name: 'Müzik',
      categoryPublicId: 'arts',
      categoryName: 'Sanat',
      selected: false,
    },
    {
      publicId: 'news',
      slug: 'news',
      name: 'Haberler',
      categoryPublicId: 'media',
      categoryName: 'Medya',
      selected: false,
      groupAdminOnly: true,
    },
  ],
}));

describe('group interest selection', () => {
  it('offers News as a separate optional field only in management', async () => {
    const view = render(
      <form>
        <GroupInterestFields locale="tr" admin />
      </form>,
    );
    const user = userEvent.setup();
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'İlgi kategorisi' }),
      'outdoors',
    );
    await user.click(screen.getByRole('radio', { name: 'Yürüyüş' }));
    const newsSelect = screen.getByRole('combobox', { name: /Yöneticiye özel ek alan/ });
    await user.selectOptions(newsSelect, 'news');
    expect(readAdminGroupInterests(new FormData(view.container.querySelector('form')!))).toEqual({
      interestCategoryPublicId: 'outdoors',
      interestPublicIds: ['walking'],
      newsInterestPublicId: 'news',
    });
    expect(screen.queryByRole('radio', { name: 'Haberler' })).not.toBeInTheDocument();
  });
  it('allows exactly one interest, excludes News and clears selection when the main category changes', async () => {
    const submitted = vi.fn();
    const view = render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitted(readGroupInterests(new FormData(event.currentTarget)));
        }}
      >
        <GroupInterestFields locale="tr" />
        <button>Kaydet</button>
      </form>,
    );
    const user = userEvent.setup();
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'İlgi kategorisi' }),
      'outdoors',
    );
    expect(screen.queryByRole('option', { name: 'Medya' })).not.toBeInTheDocument();
    expect(screen.queryByText('Haberler')).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Yürüyüş' }));
    await user.type(screen.getByRole('searchbox'), 'Kamp');
    await user.click(screen.getByRole('radio', { name: 'Kamp' }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(submitted).toHaveBeenLastCalledWith({
      interestCategoryPublicId: 'outdoors',
      interestPublicIds: ['camping'],
    });
    await user.selectOptions(screen.getByRole('combobox'), 'arts');
    expect(screen.getByRole('radio', { name: 'Müzik' })).not.toBeChecked();
    expect(readGroupInterests(new FormData(view.container.querySelector('form')!))).toEqual({
      interestCategoryPublicId: 'arts',
      interestPublicIds: [],
    });
  });
});
