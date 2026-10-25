'use client';

import type { Group, MemberInterest } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { InlineAlert } from '../../components/ui';
import type { Locale } from '../locale';
import { fetchMemberInterests } from '../survey/survey-api';

const copy = {
  tr: {
    category: 'İlgi kategorisi',
    interests: 'İlgi alanları',
    choose: 'Kategori seçin',
    search: 'İlgi alanı ara',
    hint: 'Bir ana kategori ve o kategoriden en az bir ilgi alanı seçin.',
    loading: 'İlgi alanları yükleniyor…',
    error: 'İlgi alanları yüklenemedi.',
    empty: 'Bu kategoride kullanılabilir ilgi alanı yok.',
    review:
      'Bu grubun eski kategorisi inceleme bekliyor. Platform ilgi alanlarını seçerek güncelleyin.',
  },
  en: {
    category: 'Interest category',
    interests: 'Interests',
    choose: 'Choose a category',
    search: 'Search interests',
    hint: 'Choose one category and at least one interest in it.',
    loading: 'Loading interests…',
    error: 'Interests could not be loaded.',
    empty: 'No available interests in this category.',
    review: 'This group’s legacy category needs review. Select platform interests to update it.',
  },
  de: {
    category: 'Interessenkategorie',
    interests: 'Interessen',
    choose: 'Kategorie wählen',
    search: 'Interessen suchen',
    hint: 'Wähle eine Kategorie und mindestens ein zugehöriges Interesse.',
    loading: 'Interessen werden geladen…',
    error: 'Interessen konnten nicht geladen werden.',
    empty: 'Keine verfügbaren Interessen in dieser Kategorie.',
    review: 'Die alte Gruppenkategorie muss überprüft werden. Wähle Plattforminteressen aus.',
  },
};

export function readGroupInterests(form: FormData) {
  return {
    interestCategoryPublicId: String(form.get('interestCategoryPublicId') ?? ''),
    interestPublicIds: form.getAll('interestPublicIds').map(String),
  };
}

export function GroupInterestFields({ locale, group }: { locale: Locale; group?: Group }) {
  const text = copy[locale];
  const [catalog, setCatalog] = useState<MemberInterest[] | null>(null);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState(group?.interestCategoryPublicId ?? '');
  const [selected, setSelected] = useState<string[]>(
    group?.interests?.map((interest) => interest.publicId) ?? [],
  );
  const [search, setSearch] = useState('');
  useEffect(() => {
    let active = true;
    void fetchMemberInterests()
      .then((items) => {
        if (active) setCatalog(items);
      })
      .catch(() => {
        if (active) {
          setCatalog([]);
          setError(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  const categories = [
    ...new Map(
      (catalog ?? []).map((interest) => [interest.categoryPublicId, interest.categoryName]),
    ).entries(),
  ];
  const interests = (catalog ?? []).filter((interest) => interest.categoryPublicId === category);
  const visible = interests.filter((interest) =>
    interest.name.toLocaleLowerCase(locale).includes(search.toLocaleLowerCase(locale)),
  );
  return (
    <fieldset className="group-interest-fields">
      <legend>{text.interests}</legend>
      {group && group.interestReviewRequired !== false ? (
        <InlineAlert>{text.review}</InlineAlert>
      ) : null}
      {error ? <InlineAlert>{text.error}</InlineAlert> : null}
      {catalog === null ? (
        <p role="status">{text.loading}</p>
      ) : (
        <>
          <label className="ss-label">
            {text.category}
            <select
              name="interestCategoryPublicId"
              value={category}
              required
              onChange={(event) => {
                setCategory(event.target.value);
                setSelected([]);
                setSearch('');
              }}
            >
              <option value="">{text.choose}</option>
              {categories.map(([identifier, name]) => (
                <option key={identifier} value={identifier}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <p className="ss-head__lead">{text.hint}</p>
          {category ? (
            <>
              <label className="ss-label">
                {text.search}
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <div className="group-interest-options">
                {visible.map((interest, index) => (
                  <label key={interest.publicId} className="ss-check">
                    <input
                      type="checkbox"
                      name="interestPublicIds"
                      value={interest.publicId}
                      checked={selected.includes(interest.publicId)}
                      required={selected.length === 0 && index === 0}
                      onChange={(event) =>
                        setSelected((current) =>
                          event.target.checked
                            ? [...current, interest.publicId]
                            : current.filter((identifier) => identifier !== interest.publicId),
                        )
                      }
                    />
                    {interest.name}
                  </label>
                ))}
                {visible.length === 0 ? <p>{text.empty}</p> : null}
                {selected
                  .filter(
                    (identifier) => !visible.some((interest) => interest.publicId === identifier),
                  )
                  .map((identifier) => (
                    <input
                      key={identifier}
                      type="hidden"
                      name="interestPublicIds"
                      value={identifier}
                    />
                  ))}
              </div>
            </>
          ) : null}
        </>
      )}
    </fieldset>
  );
}
