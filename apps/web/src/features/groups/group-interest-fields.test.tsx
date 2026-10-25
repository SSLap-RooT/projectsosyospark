import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GroupInterestFields, readGroupInterests } from './group-interest-fields';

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
  ],
}));

describe('group interest selection', () => {
  it('keeps selected interests while searching and clears them when the main category changes', async () => {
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
    await user.click(screen.getByRole('checkbox', { name: 'Yürüyüş' }));
    await user.type(screen.getByRole('searchbox'), 'Kamp');
    await user.click(screen.getByRole('checkbox', { name: 'Kamp' }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(submitted).toHaveBeenLastCalledWith({
      interestCategoryPublicId: 'outdoors',
      interestPublicIds: ['camping', 'walking'],
    });
    await user.selectOptions(screen.getByRole('combobox'), 'arts');
    expect(screen.getByRole('checkbox', { name: 'Müzik' })).not.toBeChecked();
    expect(readGroupInterests(new FormData(view.container.querySelector('form')!))).toEqual({
      interestCategoryPublicId: 'arts',
      interestPublicIds: [],
    });
  });
});
