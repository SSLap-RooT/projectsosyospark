'use client';

import type { Group, MemberInterest } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { InlineAlert } from '../../components/ui';
import type { Locale } from '../locale';
import { fetchMemberInterests } from '../survey/survey-api';

const copy = {
  tr: {
    category: 'İlgi kategorisi',
    interests: 'İlgi alanı',
    choose: 'Kategori seçin',
    search: 'İlgi alanı ara',
    hint: 'Bir ana kategori ve o kategoriden yalnızca bir ilgi alanı seçin.',
    news: 'Yöneticiye özel ek alan',
    noNews: 'Ek alan yok',
    newsHint: 'Haberler, seçilen tek ilgi alanına ek olarak yalnız yönetimden atanabilir.',
    managed: 'Yönetici tarafından eklenen alan',
    loading: 'İlgi alanları yükleniyor…',
    error: 'İlgi alanları yüklenemedi.',
    empty: 'Bu kategoride kullanılabilir ilgi alanı yok.',
    review:
      'Bu grubun eski kategorisi inceleme bekliyor. Platform ilgi alanlarını seçerek güncelleyin.',
  },
  en: {
    category: 'Interest category',
    interests: 'Interest',
    choose: 'Choose a category',
    search: 'Search interests',
    hint: 'Choose one category and exactly one interest in it.',
    news: 'Additional administrator-assigned interest',
    noNews: 'No additional interest',
    newsHint: 'News can only be assigned here, in addition to the single selected interest.',
    managed: 'Administrator-assigned interest',
    loading: 'Loading interests…',
    error: 'Interests could not be loaded.',
    empty: 'No available interests in this category.',
    review: 'This group’s legacy category needs review. Select platform interests to update it.',
  },
  de: {
    category: 'Interessenkategorie',
    interests: 'Interesse',
    choose: 'Kategorie wählen',
    search: 'Interessen suchen',
    hint: 'Wähle eine Kategorie und genau ein zugehöriges Interesse.',
    news: 'Zusätzliches, administrativ zugewiesenes Interesse',
    noNews: 'Kein zusätzliches Interesse',
    newsHint: 'Nachrichten können nur hier zusätzlich zum gewählten Interesse zugewiesen werden.',
    managed: 'Administrativ zugewiesenes Interesse',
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

export function readAdminGroupInterests(form: FormData) {
  return {
    ...readGroupInterests(form),
    newsInterestPublicId: String(form.get('newsInterestPublicId') ?? '') || null,
  };
}

export function GroupInterestFields({
  locale,
  group,
  admin = false,
}: {
  locale: Locale;
  group?: Group;
  admin?: boolean;
}) {
  const text = copy[locale];
  const [catalog, setCatalog] = useState<MemberInterest[] | null>(null);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState(group?.interestCategoryPublicId ?? '');
  const primary = group?.interests?.filter((interest) => !interest.adminAssigned) ?? [];
  const assignedNews = group?.interests?.find((interest) => interest.adminAssigned);
  const [selected, setSelected] = useState(primary.length === 1 ? primary[0]!.publicId : '');
  const [news, setNews] = useState(assignedNews?.publicId ?? '');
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
  const selectable = (catalog ?? []).filter((interest) => !interest.groupAdminOnly);
  const adminOptions = (catalog ?? []).filter((interest) => interest.groupAdminOnly);
  const categories = [
    ...new Map(
      selectable.map((interest) => [interest.categoryPublicId, interest.categoryName]),
    ).entries(),
  ];
  const interests = selectable.filter((interest) => interest.categoryPublicId === category);
  const selectedId = interests.some((interest) => interest.publicId === selected) ? selected : '';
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
                setSelected('');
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
                {visible.map((interest) => (
                  <label key={interest.publicId} className="ss-check">
                    <input
                      type="radio"
                      name="interestPublicIds"
                      value={interest.publicId}
                      checked={selectedId === interest.publicId}
                      required={!selectedId}
                      onChange={() => setSelected(interest.publicId)}
                    />
                    {interest.name}
                  </label>
                ))}
                {visible.length === 0 ? <p>{text.empty}</p> : null}
                {selectedId && !visible.some((interest) => interest.publicId === selectedId) ? (
                  <input type="hidden" name="interestPublicIds" value={selectedId} />
                ) : null}
              </div>
            </>
          ) : null}
          {admin ? (
            <label className="ss-label">
              {text.news}
              <select
                name="newsInterestPublicId"
                value={news}
                onChange={(event) => setNews(event.target.value)}
              >
                <option value="">{text.noNews}</option>
                {assignedNews &&
                !adminOptions.some((interest) => interest.publicId === assignedNews.publicId) ? (
                  <option value={assignedNews.publicId}>{assignedNews.name}</option>
                ) : null}
                {adminOptions.map((interest) => (
                  <option key={interest.publicId} value={interest.publicId}>
                    {interest.name}
                  </option>
                ))}
              </select>
              <span className="ss-head__lead">{text.newsHint}</span>
            </label>
          ) : assignedNews ? (
            <p className="ss-head__lead">
              {text.managed}: <strong>{assignedNews.name}</strong>
            </p>
          ) : null}
        </>
      )}
    </fieldset>
  );
}
