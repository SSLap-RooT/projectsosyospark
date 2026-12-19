import type { Locale } from './locales';

export interface Messages {
  brandName: string;
  brandTagline: string;
  skipToContent: string;
  locationLabel: string;
  searchLabel: string;
  searchPlaceholder: string;
  notificationsLabel: string;
  profileMenuLabel: string;
  previewNotice: string;
  pageTitle: string;
  pageLead: string;
  districtScope: string;
  feedPreviewTitle: string;
  emptyFeedTitle: string;
  emptyFeedDescription: string;
  feed: {
    title: string;
    placeholder: string;
    scopeLabel: string;
    scopeDistrict: string;
    scopeProvince: string;
    visibilityLabel: string;
    visibilityPublic: string;
    visibilitySameCity: string;
    visibilityFriends: string;
    friendsBadge: string;
    businessBadge: string;
    boostedBadge: string;
    addImages: string;
    addPhoto: string;
    addVideo: string;
    addEmoji: string;
    videoUnavailable: string;
    videoTooLong: string;
    tagFriend: string;
    tagBusiness: string;
    tagSearchPlaceholder: string;
    tagOptionsLoading: string;
    tagOptionsEmpty: string;
    removeTag: string;
    taggedWith: string;
    taggedBusinessAt: string;
    removeImage: string;
    uploading: string;
    mediaError: string;
    fileTooLarge: string;
    contentRequired: string;
    submit: string;
    submitting: string;
    submitError: string;
    loadError: string;
    retry: string;
    emptyDescription: string;
    emptyDescriptionLocked: string;
    loadMore: string;
    loadingMore: string;
    loading: string;
    delete: string;
    report: string;
    deleteConfirm: string;
    deleteError: string;
    like: string;
    unlike: string;
    likeError: string;
    save: string;
    saved: string;
    unsave: string;
    showComments: string;
    hideComments: string;
    commentsLabel: string;
    commentsLoading: string;
    commentsLoadError: string;
    commentsEmpty: string;
    loadMoreComments: string;
    commentPlaceholder: string;
    commentRequired: string;
    commentSubmit: string;
    commentSubmitting: string;
    commentSubmitError: string;
    editComment: string;
    saveComment: string;
    cancelComment: string;
    deleteComment: string;
    commentUpdateError: string;
    commentDeleteError: string;
    repostLabel: string;
    repostUnavailable: string;
    pollVotes: string;
    pollClosed: string;
    pollToggle: string;
    pollOption: string;
    pollAddOption: string;
    pollRemoveOption: string;
    lockedTitle: string;
    lockedBody: string;
    lockedCta: string;
    checkingTitle: string;
    checkingBody: string;
    composerOpen: string;
    composeTitle: string;
    composeSelectEvent: string;
    composeSelectInterest: string;
    composeScrollPrevious: string;
    composeScrollNext: string;
    composeInterestSetup: string;
    composeManageInterests: string;
    composeInterestBack: string;
    composeInterestPlaceholder: string;
    composeRemainingPosts: string;
    composeRemainingInterestPosts: string;
    composeRemainingFeed: string;
    composeShowInFeed: string;
    composeFeedQuotaUsed: string;
    composeWindowHint: string;
    composeEmptyTitle: string;
    composeEmptyBody: string;
    composeBack: string;
    composePlaceholder: string;
    composeOpen: string;
    eventPostsTitle: string;
    eventPostsEmpty: string;
    storyUploading: string;
    storyQuota: string;
    storyLimitReached: string;
    storyVideoTooLong: string;
    storyNext: string;
    storyPrevious: string;
    storyDelete: string;
    storyDeleteError: string;
    storyLike: string;
    storyUnlike: string;
    storySave: string;
    storyUnsave: string;
    storyShare: string;
    storyShareTitle: string;
    storySharePrompt: string;
    storyShareSend: string;
    storyShareCancel: string;
    storyShareSent: string;
    storyShareError: string;
    storyLikeError: string;
    storySaveError: string;
    storyArchiveTitle: string;
    storyArchiveEmpty: string;
    storyArchiveCount: string;
    postDetailTitle: string;
    postNotFound: string;
    postNotFoundLead: string;
  };
  infraStatusTitle: string;
  infraLoading: string;
  infraReady: string;
  infraUnavailable: string;
  upcomingEventsTitle: string;
  activeEventsTitle: string;
  suggestedGroupsTitle: string;
  offlineTitle: string;
  offlineDescription: string;
  offlineBackHome: string;
  closeLabel: string;
  mainNavLabel: string;
  mobileNavLabel: string;
  desktopNav: {
    pharmacies: string;
    publicNews: string;
    home: string;
    friends: string;
    groups: string;
    events: string;
    organizations: string;
    campaigns: string;
    explore: string;
    saved: string;
    messages: string;
    auctions: string;
    wallet: string;
    premium: string;
    notifications: string;
    profile: string;
    settings: string;
  };
  mobileNav: {
    home: string;
    explore: string;
    create: string;
    events: string;
    profile: string;
  };
  a11y: {
    openSearch: string;
    openNotifications: string;
    openProfileMenu: string;
    brandMark: string;
    switchToDarkTheme: string;
    switchToLightTheme: string;
  };
  emailVerification: {
    title: string;
    lead: string;
    verifying: string;
    verified: string;
    invalidLink: string;
    pendingNote: string;
    emailLabel: string;
    resendButton: string;
    resendError: string;
    loginButton: string;
    backToLogin: string;
  };
  auth: {
    experienceTitle: string;
    experienceBody: string;
    experienceStatPeople: string;
    experienceStatPlaces: string;
    experienceStatEvents: string;
    loginTitle: string;
    loginLead: string;
    loginSubmit: string;
    registerTitle: string;
    registerLead: string;
    registerSubmit: string;
    emailLabel: string;
    passwordLabel: string;
    usernameLabel: string;
    usernameHint: string;
    firstNameLabel: string;
    lastNameLabel: string;
    birthDateLabel: string;
    hideLastNameLabel: string;
    passwordHint: string;
    showPassword: string;
    hidePassword: string;
    termsPrefix: string;
    termsLink: string;
    privacyPrefix: string;
    privacyLink: string;
    goToRegister: string;
    goToLogin: string;
    logout: string;
    loginLink: string;
    profileLink: string;
    securityLink: string;
    socialComingSoon: string;
    errorGeneric: string;
    errorValidation: string;
    errorInvalidCredentials: string;
    errorAccountUnavailable: string;
    errorEmailTaken: string;
    errorEmailInvalid: string;
    errorUsernameTaken: string;
    errorUsernameReserved: string;
    errorUnderage: string;
    errorConsentRequired: string;
    errorBirthDateInvalid: string;
    errorPasswordTooShort: string;
    errorPasswordTooLong: string;
    errorPasswordLetterRequired: string;
    errorPasswordNumberRequired: string;
    errorRateLimited: string;
    errorForbiddenOrigin: string;
    errorCaptchaRequired: string;
    errorCaptchaFailed: string;
    errorCaptchaUnavailable: string;
  };
  profile: {
    title: string;
    editTitle: string;
    editLead: string;
    coverEyebrow: string;
    bioEmpty: string;
    profileSummary: string;
    accountDetailsTitle: string;
    quickActionsTitle: string;
    emailLabel: string;
    memberSinceLabel: string;
    hideLastNameLabel: string;
    bioLabel: string;
    bioHint: string;
    interestsLabel: string;
    interestsHint: string;
    selectAllInterests: string;
    allInterestsSelected: string;
    clearInterests: string;
    optionalInterests: string;
    finishInterests: string;
    clearInterestCategory: string;
    interestsLoading: string;
    interestsRequired: string;
    interestsLoadError: string;
    editLink: string;
    securityLink: string;
    locationLink: string;
    saveSubmit: string;
    saveSuccess: string;
    uploadSuccess: string;
    backToProfile: string;
    yes: string;
    no: string;
  };
  social: {
    friendsTitle: string;
    requestsTitle: string;
    incomingTitle: string;
    outgoingTitle: string;
    emptyFriends: string;
    emptyIncoming: string;
    emptyOutgoing: string;
    sendRequest: string;
    cancelRequest: string;
    accept: string;
    reject: string;
    removeFriend: string;
    sendMessage: string;
    block: string;
    unblock: string;
    mute: string;
    unmute: string;
    friends: string;
    friendCount: string;
    memberSince: string;
    location: string;
    privateProfile: string;
    loading: string;
    error: string;
    friendsLead: string;
    requestsLead: string;
    discoverTitle: string;
    discoverLead: string;
    searchPlaceholder: string;
    searchHint: string;
    searchEmpty: string;
    aboutTitle: string;
    friendsPreviewTitle: string;
    viewAllFriends: string;
    pendingLabel: string;
    friendLabel: string;
    blockedNote: string;
    mutedNote: string;
    profileNotFound: string;
    friendsPrivate: string;
    postsTitle: string;
    postsEmpty: string;
    postsEmptyOwn: string;
    nearbyPeople: string;
    sameDistrict: string;
    surroundingArea: string;
    sameProvince: string;
    eventCoattendees: string;
    sharedEvent: string;
    emptyDiscover: string;
    tabPosts: string;
    tabAbout: string;
    tabFriends: string;
    tabEvents: string;
    tabGroups: string;
    tabStories: string;
    tabInterests: string;
    emptyProfileStories: string;
    emptyProfileInterests: string;
    interestsTitle: string;
    badgesTitle: string;
    badgesEmpty: string;
    badgeEarned: string;
    mutualFriends: string;
    sharedGroups: string;
    sharedEventNamed: string;
    sharedEvents: string;
    friendsAttending: string;
    friendsInGroup: string;
    emptyProfileEvents: string;
    emptyProfileGroups: string;
    attendedLabel: string;
    verifiedAttendanceLabel: string;
  };
  explore: {
    title: string;
    lead: string;
    all: string;
    people: string;
    events: string;
    groups: string;
    businesses: string;
    campaigns: string;
    empty: string;
    error: string;
    nearbyPeople: string;
    upcomingEvents: string;
    nearbyGroups: string;
    nearbyBusinesses: string;
    nearbyCampaigns: string;
    addFriend: string;
    viewAll: string;
    emptyPeople: string;
    emptyEvents: string;
    emptyGroups: string;
    emptyBusinesses: string;
    emptyCampaigns: string;
    sameDistrict: string;
    sameCity: string;
    viewProfile: string;
    viewEvent: string;
    joinEvent: string;
    joinedEvent: string;
    joinWaitlist: string;
    activeCampaign: string;
  };
  saved: {
    title: string;
    lead: string;
    all: string;
    posts: string;
    events: string;
    groups: string;
    businesses: string;
    campaigns: string;
    empty: string;
    error: string;
    save: string;
    saved: string;
    unsave: string;
  };
  calendar: {
    title: string;
    lead: string;
    viewCalendar: string;
    viewList: string;
    today: string;
    week: string;
    upcoming: string;
    past: string;
    empty: string;
    error: string;
    open: string;
    going: string;
    here: string;
    attended: string;
    verified: string;
  };
  groups: {
    title: string;
    lead: string;
    create: string;
    createTitle: string;
    mine: string;
    manage: string;
    name: string;
    description: string;
    category: string;
    allCategories: string;
    scope: string;
    scopeDistrict: string;
    scopeProvince: string;
    save: string;
    saving: string;
    createdDraft: string;
    empty: string;
    emptyMine: string;
    loadError: string;
    join: string;
    leave: string;
    openChat: string;
    submit: string;
    members: string;
    posts: string;
    emptyPosts: string;
    postPlaceholder: string;
    post: string;
    likes: string;
    comments: string;
    makeModerator: string;
    remove: string;
    error: string;
    detail: string;
    about: string;
    membersTitle: string;
    memberSince: string;
    roleLabels: Record<string, string>;
    pendingNote: string;
    draftNote: string;
    rejectedNote: string;
    changesNote: string;
    joinNote: string;
    spokespersons: string;
    spokespersonRole: string;
    categoryLabels: Record<string, string>;
    emptyCategories: string;
    categoriesLoading: string;
    tabPosts: string;
    tabAbout: string;
    tabMembers: string;
    tabEvents: string;
    tabChat: string;
    manageGeneral: string;
    manageAppearance: string;
    manageMembers: string;
    manageRoles: string;
    manageContents: string;
    manageComments: string;
    manageModeration: string;
    manageChannels: string;
    manageEvents: string;
    manageSettings: string;
    avatarLabel: string;
    coverLabel: string;
    uploadImage: string;
    changeImage: string;
    removeImage: string;
    banned: string;
    ban: string;
    unban: string;
    banReason: string;
    banUntil: string;
    permanent: string;
    temporary: string;
    bannedBy: string;
    bannedAt: string;
    bannedNote: string;
    filterAll: string;
    filterAdmins: string;
    filterModerators: string;
    filterMembers: string;
    filterBanned: string;
    searchMembers: string;
    makeAdmin: string;
    makeMember: string;
    hideContent: string;
    moderationReason: string;
    reported: string;
    recentActions: string;
    archiveChannel: string;
    restoreChannel: string;
    createEvent: string;
    emptyBans: string;
    emptyComments: string;
    emptyEvents: string;
    emptyModeration: string;
  };
  security: {
    title: string;
    lead: string;
    cardTitle: string;
    cardBody: string;
    currentPasswordLabel: string;
    newPasswordLabel: string;
    submit: string;
    success: string;
    errorCurrentInvalid: string;
    errorReuse: string;
  };
  onboarding: {
    locationTitle: string;
    locationLead: string;
    welcomeTitle: string;
    privacyNote: string;
    localFeedTitle: string;
    localFeedBody: string;
    nearbyTitle: string;
    nearbyBody: string;
    locationBody: string;
    provinceLabel: string;
    districtLabel: string;
    districtPlaceholder: string;
    submit: string;
    saving: string;
    saveError: string;
    waitError: string;
  };
  locationSettings: {
    title: string;
    waitWarning: string;
    lead: string;
    currentTitle: string;
    empty: string;
    policyNote: string;
    pendingTitle: string;
    pendingLead: string;
    currentLabel: string;
    requestedLabel: string;
    statusLabel: string;
    pendingStatus: string;
    requestDateLabel: string;
    changeTitle: string;
    newProvinceLabel: string;
    newDistrictLabel: string;
    submit: string;
    saving: string;
    success: string;
    cancel: string;
    cancelling: string;
    cancelled: string;
    loadError: string;
    pendingError: string;
    sameLocationError: string;
    cancelError: string;
    relationError: string;
  };
  premiumRail: {
    body: string;
    cta: string;
    badge: string;
  };
  /** Backend status codes rendered as human labels. Keyed by the raw status. */
  states: Record<string, string>;
  notificationCenter: {
    title: string;
    lead: string;
    /** Keyed by backend notification type; phrased as a clause after the actor. */
    types: Record<string, string>;
  };
  /** Shared vocabulary for the app shell and every product surface. */
  shell: {
    myOrganizations: string;
    adminConsole: string;
    manageSection: string;
    discoverSection: string;
    accountSection: string;
    composeCta: string;
    notificationsTitle: string;
    notificationsEmpty: string;
    markAllRead: string;
    markRead: string;
    unread: string;
    viewAll: string;
    storiesTitle: string;
    addStory: string;
    peopleYouMayKnow: string;
    peopleEmpty: string;
    upcomingEventsEmpty: string;
    activeEventsEmpty: string;
    suggestedGroupsEmpty: string;
    adSlot1: string;
    adSlot2: string;
    adSlotEmpty: string;
    memberCount: string;
    retry: string;
    loading: string;
    errorTitle: string;
    errorBody: string;
    forbiddenTitle: string;
    forbiddenBody: string;
    notFoundTitle: string;
    notFoundBody: string;
    cancel: string;
    close: string;
    save: string;
    saving: string;
    delete: string;
    remove: string;
    confirm: string;
    edit: string;
    back: string;
    more: string;
    sponsored: string;
    premiumBadge: string;
    deletePostTitle: string;
    deletePostBody: string;
    sharePost: string;
    reasonLabel: string;
    optionalReason: string;
    searchPeople: string;
    seeProfile: string;
    statusDraft: string;
    statusPending: string;
    statusApproved: string;
    statusRejected: string;
    statusActive: string;
    statusSuspended: string;
    statusCancelled: string;
    statusCompleted: string;
    statusExpired: string;
    statusWaitlist: string;
    statusPaymentPending: string;
    statusScheduled: string;
  };
  showcase: {
    title: string;
    myShowcase: string;
    manageShowcase: string;
    tabShowcase: string;
    emptyTitle: string;
    emptyDescription: string;
    emptyProfileShowcase: string;
    publicProfileOwnerNote: string;
    createTitle: string;
    editTitle: string;
    formTitleLabel: string;
    formTitlePlaceholder: string;
    formDescriptionLabel: string;
    formDescriptionPlaceholder: string;
    formPriceLabel: string;
    formPricePlaceholder: string;
    formItemTypeLabel: string;
    itemTypeSecondHand: string;
    itemTypeHandmade: string;
    formDeliveryMethodLabel: string;
    deliveryHandDelivery: string;
    deliveryShipping: string;
    formLocationNoteLabel: string;
    formLocationNotePlaceholder: string;
    imagesLabel: string;
    imagesHint: string;
    uploadImage: string;
    deleteImage: string;
    quotaUsed: string;
    quotaFull: string;
    statusDraft: string;
    statusActive: string;
    statusReserved: string;
    statusSold: string;
    statusArchived: string;
    publishAction: string;
    reserveAction: string;
    soldAction: string;
    archiveAction: string;
    editAction: string;
    deleteAction: string;
    contactSeller: string;
    sellerTitle: string;
    productDetails: string;
    messagesTitle: string;
    conversationsTitle: string;
    emptyConversations: string;
    messagePlaceholder: string;
    sendMessage: string;
    conversationClosedBanner: string;
    conversationReservedBanner: string;
    premiumRequiredTitle: string;
    premiumRequiredDescription: string;
    premiumGraceBanner: string;
    prohibitedContentError: string;
    imageLimitError: string;
    priceRequired: string;
    titleRequired: string;
    descriptionRequired: string;
    loadError: string;
    submitError: string;
  };
}

const tr: Messages = {
  brandName: 'SosyoSpark',
  brandTagline: 'Yerel sosyal bağlantı',
  skipToContent: 'İçeriğe atla',
  locationLabel: 'Konum',
  searchLabel: 'Ara',
  searchPlaceholder: 'Ara…',
  notificationsLabel: 'Bildirimler',
  profileMenuLabel: 'Profil menüsü',
  previewNotice: 'Konum seçildikten sonra yerel akışın burada açılır.',
  pageTitle: 'Ana sayfa',
  pageLead: 'İl ve ilçe seçerek yerel sosyal ağa katıl.',
  districtScope: 'İlçe kapsamı',
  feedPreviewTitle: 'Ana akış',
  emptyFeedTitle: 'Henüz paylaşım yok',
  emptyFeedDescription: 'Şehrindeki paylaşımlar burada görünecek.',
  feed: {
    title: 'Ana akış',
    placeholder: 'Mahallende neler oluyor?',
    scopeLabel: 'Kapsam',
    scopeDistrict: 'İlçe',
    scopeProvince: 'İl',
    visibilityLabel: 'Görünürlük',
    visibilityPublic: 'Herkese açık',
    visibilitySameCity: 'Aynı şehir',
    visibilityFriends: 'Sadece arkadaşlarım',
    friendsBadge: 'Arkadaşlara özel',
    businessBadge: 'İşletme',
    boostedBadge: 'Öne çıkan',
    addImages: 'Görsel ekle',
    addPhoto: 'Fotoğraf',
    addVideo: 'Video',
    addEmoji: 'Emoji',
    videoUnavailable: 'Video paylaşımı mevcut medya altyapısında henüz desteklenmiyor.',
    videoTooLong: 'Video en fazla 3 dakika olabilir.',
    tagFriend: 'Arkadaş Etiketle',
    tagBusiness: 'İşletme Etiketle',
    tagSearchPlaceholder: 'Ara',
    tagOptionsLoading: 'Seçenekler yükleniyor',
    tagOptionsEmpty: 'Uygun sonuç bulunamadı.',
    removeTag: 'Etiketi kaldır',
    taggedWith: 'ile birlikte',
    taggedBusinessAt: 'mekânında',
    removeImage: 'Kaldır',
    uploading: 'Yükleniyor',
    mediaError: 'Görsel yüklenemedi.',
    fileTooLarge: 'Dosya çok büyük. En fazla {size} olabilir.',
    contentRequired: 'Metin veya en az bir görsel ekleyin.',
    submit: 'Gönder',
    submitting: 'Gönderiliyor',
    submitError: 'Gönderi oluşturulamadı.',
    loadError: 'Akış yüklenemedi.',
    retry: 'Tekrar dene',
    emptyDescription: 'İlk paylaşımı siz yapabilirsiniz.',
    emptyDescriptionLocked: 'Şehrindeki paylaşımlar burada görünecek.',
    loadMore: 'Daha fazla yükle',
    loadingMore: 'Yükleniyor',
    loading: 'Akış yükleniyor',
    delete: 'Sil',
    report: 'Şikâyet et',
    deleteConfirm: 'Bu gönderi silinsin mi?',
    deleteError: 'Gönderi silinemedi.',
    like: 'Beğen',
    unlike: 'Beğeniyi kaldır',
    likeError: 'Beğeni güncellenemedi.',
    save: 'Kaydet',
    saved: 'Kaydedildi',
    unsave: 'Kayıttan kaldır',
    showComments: 'Yorumlar',
    hideComments: 'Yorumları gizle',
    commentsLabel: 'Yorumlar',
    commentsLoading: 'Yorumlar yükleniyor',
    commentsLoadError: 'Yorumlar yüklenemedi.',
    commentsEmpty: 'Henüz yorum yok.',
    loadMoreComments: 'Daha fazla yorum',
    commentPlaceholder: 'Yorum yaz',
    commentRequired: 'Yorum boş olamaz.',
    commentSubmit: 'Yorumla',
    commentSubmitting: 'Gönderiliyor',
    commentSubmitError: 'Yorum gönderilemedi.',
    editComment: 'Düzenle',
    saveComment: 'Kaydet',
    cancelComment: 'Vazgeç',
    deleteComment: 'Sil',
    commentUpdateError: 'Yorum güncellenemedi.',
    commentDeleteError: 'Yorum silinemedi.',
    repostLabel: 'Repost',
    repostUnavailable: 'Bu içerik artık görüntülenemiyor.',
    pollVotes: 'oy',
    pollClosed: 'anket kapandı',
    pollToggle: 'Anket',
    pollOption: 'Seçenek',
    pollAddOption: 'Seçenek ekle',
    pollRemoveOption: 'Son seçeneği kaldır',
    lockedTitle: 'Paylaşım için etkinlikte bulunman gerekir',
    lockedBody:
      'Şehir akışında paylaşım için bir SosyoSpark etkinliğinde Buradayım demen veya katılımının doğrulanması gerekir. Yalnızca katılmak yeterli değildir.',
    lockedCta: 'Etkinlikleri keşfet',
    checkingTitle: 'Paylaşım durumu kontrol ediliyor',
    checkingBody: 'Birkaç saniye içinde hazır olur.',
    composerOpen: 'Ne paylaşmak istersin?',
    composeTitle: 'Paylaşım Yap',
    composeSelectEvent: 'Paylaşım yapılacak etkinlik:',
    composeSelectInterest: 'Serbest paylaşım',
    composeScrollPrevious: 'Önceki ilgi alanları',
    composeScrollNext: 'Sonraki ilgi alanları',
    composeInterestSetup: 'Serbest paylaşım yapmak için profilinden bir ilgi alanı seç.',
    composeManageInterests: 'İlgi alanlarım',
    composeInterestBack: 'İlgi alanını değiştir',
    composeInterestPlaceholder: 'Bu ilgi alanıyla ilgili ne paylaşmak istiyorsun?',
    composeRemainingPosts: '{remaining} / {max} paylaşım hakkın kaldı',
    composeRemainingInterestPosts: '{remaining} / {max} günlük hakkın kaldı · 03.00’te yenilenir',
    composeRemainingFeed: '{remaining} / {max} Ana Akış hakkın kaldı',
    composeShowInFeed: 'Ana Akışta da göster',
    composeFeedQuotaUsed: 'Bu etkinlik için 2 Ana Akış paylaşım hakkını kullandın.',
    composeWindowHint: 'Paylaşım hakları etkinlik bittikten sonraki 3 gün boyunca kullanılabilir.',
    composeEmptyTitle: 'Paylaşım için etkinlikte bulunman gerekir',
    composeEmptyBody:
      "Bir etkinlikte 'Buradayım' dediğinde veya katılımın doğrulandığında paylaşım yapabilirsin.",
    composeBack: 'Etkinliği değiştir',
    composePlaceholder: 'Bugünkü etkinlikle ilgili ne paylaşmak istiyorsun?',
    composeOpen: 'Paylaşım yap',
    eventPostsTitle: 'Paylaşımlar',
    eventPostsEmpty: 'Bu etkinlik için henüz paylaşım yok.',
    storyUploading: 'Hikâye yükleniyor',
    storyQuota: '{active} / {max} aktif hikâyen var',
    storyLimitReached:
      'En fazla 5 aktif hikâye paylaşabilirsin. Bir hikâyen sona erdiğinde yeniden paylaşabilirsin.',
    storyVideoTooLong: 'Hikâye videosu en fazla 15 saniye olabilir.',
    storyNext: 'Sonraki hikâye',
    storyPrevious: 'Önceki hikâye',
    storyDelete: 'Hikâyeyi sil',
    storyDeleteError: 'Hikâye silinemedi.',
    storyLike: 'Beğen',
    storyUnlike: 'Beğeniyi kaldır',
    storySave: 'Kaydet',
    storyUnsave: 'Kaydedilenlerden çıkar',
    storyShare: 'Mesaj olarak gönder',
    storyShareTitle: 'Hikâyeyi Paylaş',
    storySharePrompt: 'Göndermek istediğin kullanıcının adını gir:',
    storyShareSend: 'Gönder',
    storyShareCancel: 'İptal',
    storyShareSent: 'Hikâye mesaj olarak gönderildi.',
    storyShareError: 'Hikâye paylaşılamadı.',
    storyLikeError: 'Beğeni işlemi başarısız oldu.',
    storySaveError: 'Kaydetme işlemi başarısız oldu.',
    storyArchiveTitle: 'Geçmiş Hikâyeler',
    storyArchiveEmpty: 'Henüz arşivlenmiş hikâye yok.',
    storyArchiveCount: '{count} hikâye',
    postDetailTitle: 'Gönderi',
    postNotFound: 'Gönderi bulunamadı',
    postNotFoundLead: 'Bu içerik silinmiş olabilir veya konum kapsamınız dışında.',
  },
  infraStatusTitle: 'Altyapı durumu',
  infraLoading: 'Yükleniyor',
  infraReady: 'Hazır',
  infraUnavailable: 'Geçici olarak erişilemiyor',
  upcomingEventsTitle: 'Yaklaşan etkinlikler',
  activeEventsTitle: 'Aktif etkinlikler',
  suggestedGroupsTitle: 'Önerilen gruplar',
  offlineTitle: 'Çevrimdışısınız',
  offlineDescription:
    'İnternet bağlantısı yok. Uygulama kabuğu çevrimdışı açılabilir; canlı veriler kullanılamaz.',
  offlineBackHome: 'Önizlemeye dön',
  closeLabel: 'Kapat',
  mainNavLabel: 'Ana navigasyon',
  mobileNavLabel: 'Mobil navigasyon',
  desktopNav: {
    home: 'Ana Sayfa',
    friends: 'Arkadaşlar',
    groups: 'Gruplar',
    events: 'Etkinlikler',
    organizations: 'İşletmeler',
    pharmacies: 'Nöbetçi eczaneler',
    publicNews: 'Haberler',
    campaigns: 'Kampanyalar',
    explore: 'Keşfet',
    saved: 'Kaydedilenler',
    messages: 'Mesajlar',
    auctions: 'İhaleler',
    wallet: 'Cüzdan',
    premium: 'Premium',
    notifications: 'Bildirimler',
    profile: 'Profil',
    settings: 'Ayarlar',
  },
  mobileNav: {
    home: 'Ana Sayfa',
    explore: 'Keşfet',
    create: 'Paylaş',
    events: 'Etkinlikler',
    profile: 'Profil',
  },
  a11y: {
    openSearch: 'Aramayı aç',
    openNotifications: 'Bildirimleri aç',
    openProfileMenu: 'Profil menüsünü aç',
    brandMark: 'SosyoSpark marka işareti',
    switchToDarkTheme: 'Koyu temaya geç',
    switchToLightTheme: 'Açık temaya geç',
  },
  emailVerification: {
    title: 'E-posta adresini doğrula',
    lead: 'SosyoSpark hesabının güvenliği için e-posta adresini doğrula.',
    verifying: 'E-posta adresin doğrulanıyor…',
    verified: 'E-posta adresin başarıyla doğrulandı.',
    invalidLink: 'Bu doğrulama bağlantısı geçersiz veya süresi dolmuş.',
    pendingNote: 'Hesabını kullanmaya başlamak için e-postana gönderdiğimiz bağlantıyı aç.',
    emailLabel: 'E-posta adresi',
    resendButton: 'Yeni doğrulama e-postası iste',
    resendError: 'İstek şu anda tamamlanamadı. Lütfen daha sonra tekrar dene.',
    loginButton: 'Giriş Yap',
    backToLogin: 'Girişe Dön',
  },
  auth: {
    experienceTitle: 'Mahallenizin sosyal akışı',
    experienceBody:
      'Yakındaki insanları, grupları ve etkinlikleri tek, güvenli ve yerel bir akışta buluşturuyoruz.',
    experienceStatPeople: 'Komşular',
    experienceStatPlaces: 'Yerel mekanlar',
    experienceStatEvents: 'Etkinlikler',
    loginTitle: 'Giriş yap',
    loginLead: 'Hesabınıza giriş yaparak yerel topluluğa devam edin.',
    loginSubmit: 'Giriş yap',
    registerTitle: 'Kayıt ol',
    registerLead: 'SosyoSpark’e katılın ve mahallenizi keşfedin.',
    registerSubmit: 'Hesap oluştur',
    emailLabel: 'E-posta',
    passwordLabel: 'Şifre',
    usernameLabel: 'Kullanıcı adı',
    usernameHint: '3–32 karakter; harf, rakam, . _ -',
    firstNameLabel: 'Ad',
    lastNameLabel: 'Soyad',
    birthDateLabel: 'Doğum tarihi',
    hideLastNameLabel: 'Soyadımı gizle',
    passwordHint: 'En az 10 karakter, bir harf ve bir rakam',
    showPassword: 'Şifreyi göster',
    hidePassword: 'Şifreyi gizle',
    termsPrefix: 'Kabul ediyorum:',
    termsLink: 'Kullanım koşulları',
    privacyPrefix: 'Kabul ediyorum:',
    privacyLink: 'Gizlilik politikası',
    goToRegister: 'Hesap oluştur',
    goToLogin: 'Zaten hesabım var',
    logout: 'Çıkış yap',
    loginLink: 'Giriş yap',
    profileLink: 'Profil',
    securityLink: 'Güvenlik',
    socialComingSoon: 'Google ve Apple ile giriş yakında eklenecek.',
    errorGeneric: 'Bir hata oluştu. Lütfen tekrar deneyin.',
    errorValidation: 'Lütfen formu kontrol edin.',
    errorInvalidCredentials: 'E-posta veya şifre hatalı.',
    errorAccountUnavailable: 'Hesap kullanılamıyor.',
    errorEmailTaken: 'Bu e-posta zaten kayıtlı.',
    errorEmailInvalid: 'Geçerli bir e-posta adresi girin. Örnek: ad@ornek.com',
    errorUsernameTaken: 'Bu kullanıcı adı alınmış.',
    errorUsernameReserved: 'Bu kullanıcı adı kullanılamaz. Lütfen başka bir kullanıcı adı seç.',
    errorUnderage: "SosyoSpark'a kayıt olabilmek için 18 yaşını doldurmuş olmalısınız.",
    errorConsentRequired: 'Devam etmek için onay gerekli.',
    errorBirthDateInvalid: 'Geçerli bir doğum tarihi girin.',
    errorPasswordTooShort: 'Şifre en az 10 karakter olmalı.',
    errorPasswordTooLong: 'Şifre en fazla 128 karakter olabilir.',
    errorPasswordLetterRequired: 'Şifre en az bir harf içermeli.',
    errorPasswordNumberRequired: 'Şifre en az bir rakam içermeli.',
    errorRateLimited: 'Çok fazla deneme. Lütfen biraz sonra tekrar deneyin.',
    errorForbiddenOrigin: 'İstek reddedildi.',
    errorCaptchaRequired:
      'Devam etmek için güvenlik doğrulaması gerekli. Sayfayı yenileyip tekrar deneyin.',
    errorCaptchaFailed:
      'Güvenlik doğrulaması tamamlanamadı. Lütfen sayfayı yenileyip tekrar deneyin.',
    errorCaptchaUnavailable:
      'Güvenlik doğrulaması şu anda kullanılamıyor. Lütfen birkaç dakika sonra tekrar deneyin.',
  },
  profile: {
    title: 'Profil',
    editTitle: 'Profili düzenle',
    editLead: 'Görünen adınızı ve profil bilgilerinizi güncelleyin.',
    coverEyebrow: 'Sosyal profil',
    bioEmpty: 'Henüz hakkımda eklenmedi.',
    profileSummary: 'Yerel topluluğunuzda görünen profil bilgileriniz.',
    accountDetailsTitle: 'Hesap bilgileri',
    quickActionsTitle: 'Profil işlemleri',
    emailLabel: 'E-posta',
    memberSinceLabel: 'Üyelik',
    hideLastNameLabel: 'Soyadı gizli',
    bioLabel: 'Hakkımda',
    bioHint: 'En fazla 500 karakter',
    interestsLabel: 'İlgi alanlarım',
    interestsHint:
      'İstediğin kadar ilgi alanı seçebilirsin. Zorunlu alanlar otomatik eklenir ve kaldırılamaz.',
    selectAllInterests: 'Tüm ilgi alanlarını seç',
    allInterestsSelected: 'Tümü seçildi',
    clearInterests: 'Seçimleri temizle',
    optionalInterests: 'isteğe bağlı seçim',
    finishInterests: 'Seçtiklerimle bitir',
    clearInterestCategory: 'Bu kategoriyi temizleyip geç',
    interestsLoading: 'İlgi alanları yükleniyor…',
    interestsRequired: 'En az bir ilgi alanı seçmelisin.',
    interestsLoadError: 'İlgi alanları yüklenemedi. Lütfen tekrar dene.',
    editLink: 'Düzenle',
    securityLink: 'Güvenlik ayarları',
    locationLink: 'Konum ayarları',
    saveSubmit: 'Kaydet',
    saveSuccess: 'Profil güncellendi.',
    uploadSuccess: 'Görsel yüklendi.',
    backToProfile: 'Profile dön',
    yes: 'Evet',
    no: 'Hayır',
  },
  social: {
    friendsTitle: 'Arkadaşlar',
    requestsTitle: 'Arkadaşlık istekleri',
    incomingTitle: 'Gelen istekler',
    outgoingTitle: 'Giden istekler',
    emptyFriends: 'Henüz arkadaş yok.',
    emptyIncoming: 'Gelen istek yok.',
    emptyOutgoing: 'Giden istek yok.',
    sendRequest: 'Arkadaşlık isteği gönder',
    cancelRequest: 'İsteği iptal et',
    accept: 'Kabul et',
    reject: 'Reddet',
    removeFriend: 'Arkadaşlıktan çıkar',
    sendMessage: 'Mesaj gönder',
    block: 'Engelle',
    unblock: 'Engeli kaldır',
    mute: 'Sessize al',
    unmute: 'Sessizi kaldır',
    friends: 'Arkadaşlar',
    friendCount: 'arkadaş',
    memberSince: 'Üyelik',
    location: 'Konum',
    privateProfile: 'Bu profilde yalnız sınırlı bilgiler görünüyor.',
    loading: 'Yükleniyor',
    error: 'İşlem tamamlanamadı.',
    friendsLead: 'Arkadaşların, istekler ve yeni kişiler.',
    requestsLead: 'Gelen ve gönderilen arkadaşlık istekleri.',
    discoverTitle: 'Kişileri keşfet',
    discoverLead: 'Kullanıcı adı veya isimle ara.',
    searchPlaceholder: 'Kişi ara',
    searchHint: 'Aramak için en az 2 karakter yazın.',
    searchEmpty: 'Bu aramaya uygun kişi bulunamadı.',
    aboutTitle: 'Hakkında',
    friendsPreviewTitle: 'Arkadaşlar',
    viewAllFriends: 'Tümünü gör',
    pendingLabel: 'İstek gönderildi',
    friendLabel: 'Arkadaş',
    blockedNote: 'Bu kişiyi engellediniz. İçerikleri size gösterilmez.',
    mutedNote: 'Bu kişi sessize alındı. Gönderileri akışınızda görünmez.',
    profileNotFound: 'Bu kullanıcı bulunamadı.',
    friendsPrivate: 'Bu kişinin arkadaş listesi gizli.',
    postsTitle: 'Paylaşımlar',
    postsEmpty: 'Bu kullanıcının burada görünebilir bir paylaşımı yok.',
    postsEmptyOwn: 'Etkinlik paylaşımların burada görünür.',
    nearbyPeople: 'Yakınımdakiler',
    sameDistrict: 'Aynı ilçe',
    surroundingArea: 'Yakın çevre',
    sameProvince: 'Aynı il',
    eventCoattendees: 'Katıldığım etkinliklere katılanlar',
    sharedEvent: '{title} etkinliğine birlikte katıldınız',
    emptyDiscover: 'Bu filtreye uygun kişi bulunamadı.',
    tabPosts: 'Gönderiler',
    tabAbout: 'Hakkında',
    tabFriends: 'Arkadaşlar',
    tabEvents: 'Katıldığı etkinlikler',
    tabGroups: 'Bulunduğu gruplar',
    tabStories: 'Hikâyeler',
    tabInterests: 'İlgi Alanları',
    emptyProfileStories: 'Henüz arşivlenmiş hikâye yok.',
    emptyProfileInterests: 'Henüz ilgi alanı seçilmemiş.',
    interestsTitle: 'İlgi Alanları',
    badgesTitle: 'Rozetler',
    badgesEmpty: 'Henüz rozet yok.',
    badgeEarned: 'Kazanıldı: {date}',
    mutualFriends: '{n} ortak arkadaş',
    sharedGroups: '{n} ortak grubunuz var',
    sharedEventNamed: '{title} etkinliğine birlikte katıldınız',
    sharedEvents: '{n} ortak etkinlik',
    friendsAttending: '{n} arkadaşın bu etkinliğe katılıyor',
    friendsInGroup: '{n} arkadaşın bu grupta',
    emptyProfileEvents: 'Henüz katıldığı yayınlanmış etkinlik yok.',
    emptyProfileGroups: 'Henüz görünen bir grup üyeliği yok.',
    attendedLabel: 'Katıldı',
    verifiedAttendanceLabel: 'Doğrulanmış katılım',
  },
  explore: {
    title: 'Keşfet',
    lead: 'Şehrindeki insanları, etkinlikleri ve toplulukları keşfet.',
    all: 'Tümü',
    people: 'Kişiler',
    events: 'Etkinlikler',
    groups: 'Gruplar',
    businesses: 'İşletmeler',
    campaigns: 'Kampanyalar',
    empty: 'Bu kategoride henüz keşfedilecek bir şey yok.',
    error: 'Keşif içeriği yüklenemedi.',
    nearbyPeople: 'Yakındaki Kişiler',
    upcomingEvents: 'Sana Önerilen Etkinlikler',
    nearbyGroups: 'İlgini Çekebilecek Gruplar',
    nearbyBusinesses: 'Şehrindeki İşletmeler',
    nearbyCampaigns: 'Aktif Kampanyalar',
    addFriend: 'Arkadaş ekle',
    viewAll: 'Tümünü Gör',
    emptyPeople: 'Yakınında henüz önerilebilecek kişi bulunmuyor.',
    emptyEvents: 'Şu an önerilebilecek bir etkinlik yok.',
    emptyGroups: 'İlgini çekebilecek grup henüz yok.',
    emptyBusinesses: 'Şehrinde henüz keşfedilecek işletme yok.',
    emptyCampaigns: 'Aktif kampanya bulunmuyor.',
    sameDistrict: 'Aynı ilçede',
    sameCity: 'Aynı şehirde',
    viewProfile: 'Profili gör',
    viewEvent: 'Detayı gör',
    joinEvent: 'Katıl',
    joinedEvent: 'Katılıyorsun',
    joinWaitlist: 'Yedek listeye katıl',
    activeCampaign: 'Aktif kampanya',
  },
  saved: {
    title: 'Kaydedilenler',
    lead: 'Kaydettiğin gönderiler, etkinlikler, gruplar, işletmeler ve kampanyalar.',
    all: 'Tümü',
    posts: 'Gönderiler',
    events: 'Etkinlikler',
    groups: 'Gruplar',
    businesses: 'İşletmeler',
    campaigns: 'Kampanyalar',
    empty: 'Henüz kaydedilmiş içerik yok.',
    error: 'Kaydedilenler yüklenemedi.',
    save: 'Kaydet',
    saved: 'Kaydedildi',
    unsave: 'Kaldır',
  },
  calendar: {
    title: 'Takvimim',
    lead: 'Katıldığın etkinlikler, ajanda ve ay görünümü.',
    viewCalendar: 'Takvim',
    viewList: 'Liste',
    today: 'Bugün',
    week: 'Bu Hafta',
    upcoming: 'Yaklaşan',
    past: 'Geçmiş',
    empty: 'Bu aralıkta katıldığın bir etkinlik yok.',
    error: 'Takvim yüklenemedi.',
    open: 'Takvimime git',
    going: 'Katılıyor ✓',
    here: 'Buradayım 👋',
    attended: 'Katıldın',
    verified: 'Doğrulandı ✓',
  },
  groups: {
    title: 'Gruplar',
    lead: 'Konumunuza uygun herkese açık yerel grupları keşfedin.',
    create: 'Grup oluştur',
    createTitle: 'Grup oluştur',
    mine: 'Gruplarım',
    manage: 'Yönet',
    name: 'Grup adı',
    description: 'Açıklama',
    category: 'Kategori',
    allCategories: 'Tüm kategoriler',
    scope: 'Kapsam',
    scopeDistrict: 'İlçe',
    scopeProvince: 'İl',
    save: 'Kaydet',
    saving: 'Kaydediliyor',
    createdDraft: 'Grup taslak olarak oluşturuldu. Onaya gönderebilirsiniz.',
    empty: 'Konumunuza uygun aktif grup yok.',
    emptyMine: 'Henüz bir gruba katılmadın.',
    join: 'Katıl',
    leave: 'Ayrıl',
    openChat: 'Sohbete gir',
    submit: 'Onaya gönder',
    members: 'Üyeler',
    posts: 'Gönderiler',
    emptyPosts: 'Bu grupta henüz gönderi yok.',
    postPlaceholder: 'Grupta paylaş',
    post: 'Paylaş',
    likes: 'beğeni',
    comments: 'yorum',
    makeModerator: 'Moderatör yap',
    remove: 'Çıkar',
    error: 'Grup işlemi tamamlanamadı.',
    loadError: 'Grupların yüklenirken bir sorun oluştu.',
    detail: 'Grubu gör',
    about: 'Grup hakkında',
    membersTitle: 'Üyeler',
    memberSince: 'Katılım',
    roleLabels: {
      owner: 'Kurucu',
      admin: 'Yönetici',
      moderator: 'Moderatör',
      member: 'Üye',
    },
    pendingNote: 'Bu grup yönetim onayı bekliyor. Onaylanınca herkese açık olur.',
    draftNote: 'Bu grup henüz taslak. Onaya gönderene kadar yalnız sen görebilirsin.',
    rejectedNote: 'Bu grup başvurusu reddedildi.',
    changesNote: 'Yönetim düzeltme istedi. Bilgileri güncelleyip yeniden gönderin.',
    joinNote: 'Gruba katılınca grup akışında paylaşım yapabilirsin.',
    spokespersons: 'Grup Sözcüleri',
    spokespersonRole: 'Grup Sözcüsü',
    categoryLabels: {
      'local-life': 'Yerel yaşam',
      sports: 'Spor',
      culture: 'Kültür',
      parents: 'Ebeveynler',
      'help-and-solidarity': 'Yardımlaşma',
      hobbies: 'Hobiler',
    },
    emptyCategories: 'Henüz kullanılabilir grup kategorisi bulunmuyor.',
    categoriesLoading: 'Kategoriler yükleniyor…',
    tabPosts: 'Gönderiler',
    tabAbout: 'Hakkında',
    tabMembers: 'Üyeler',
    tabEvents: 'Etkinlikler',
    tabChat: 'Sohbet',
    manageGeneral: 'Genel',
    manageAppearance: 'Görünüm',
    manageMembers: 'Üyeler',
    manageRoles: 'Roller / Yöneticiler',
    manageContents: 'İçerikler',
    manageComments: 'Yorumlar',
    manageModeration: 'Moderasyon',
    manageChannels: 'Kanallar / Sohbet',
    manageEvents: 'Etkinlikler',
    manageSettings: 'Ayarlar',
    avatarLabel: 'Grup fotoğrafı',
    coverLabel: 'Kapak resmi',
    uploadImage: 'Yükle',
    changeImage: 'Değiştir',
    removeImage: 'Kaldır',
    banned: 'Yasaklı',
    ban: 'Yasakla',
    unban: 'Yasağı kaldır',
    banReason: 'Sebep',
    banUntil: 'Bitiş tarihi',
    permanent: 'Kalıcı',
    temporary: 'Süreli',
    bannedBy: 'Yasaklayan',
    bannedAt: 'Yasak tarihi',
    bannedNote: 'Bu gruptan yasaklandınız.',
    filterAll: 'Tümü',
    filterAdmins: 'Yöneticiler',
    filterModerators: 'Moderatörler',
    filterMembers: 'Üyeler',
    filterBanned: 'Yasaklananlar',
    searchMembers: 'Üye ara',
    makeAdmin: 'Yönetici yap',
    makeMember: 'Üye yap',
    hideContent: 'Kaldır',
    moderationReason: 'Moderasyon sebebi',
    reported: 'Bildirilenler',
    recentActions: 'Son işlemler',
    archiveChannel: 'Kanalı kapat',
    restoreChannel: 'Kanalı aç',
    createEvent: 'Etkinlik oluştur',
    emptyBans: 'Yasaklı üye yok.',
    emptyComments: 'Yönetilecek yorum yok.',
    emptyEvents: 'Bu gruba ait etkinlik yok.',
    emptyModeration: 'Açık moderasyon kaydı yok.',
  },
  security: {
    title: 'Güvenlik',
    lead: 'Hesap şifrenizi buradan değiştirebilirsiniz.',
    cardTitle: 'Şifre güvenliği',
    cardBody: 'Güçlü ve benzersiz bir şifre hesabınızı ve yerel profilinizi korur.',
    currentPasswordLabel: 'Mevcut şifre',
    newPasswordLabel: 'Yeni şifre',
    submit: 'Şifreyi değiştir',
    success: 'Şifreniz güncellendi.',
    errorCurrentInvalid: 'Mevcut şifre hatalı.',
    errorReuse: 'Yeni şifre eskisiyle aynı olamaz.',
  },
  onboarding: {
    locationTitle: 'Konum seçimi',
    locationLead: 'Neredesiniz?',
    welcomeTitle: 'SosyoSpark’a hoş geldiniz',
    privacyNote:
      'Hesap konumu yerel içerik ve etkinliklere erişimini belirler. Değişiklik için 30 gün bekleme ve yönetici onayı gerekir. Keşif tercihin hesap konumunu değiştirmez.',
    localFeedTitle: 'Yerel akış',
    localFeedBody: 'İl ve ilçe seçiminiz çevrenizdeki paylaşımları öne çıkarır.',
    nearbyTitle: 'Yakındaki fırsatlar',
    nearbyBody: 'Etkinlikler, gruplar ve işletmeler size daha alakalı görünür.',
    locationBody: 'İlinizi ve ilçenizi seçerek yerel akışınızı başlatın.',
    provinceLabel: 'İl',
    districtLabel: 'İlçe',
    districtPlaceholder: 'Önce il seçin',
    submit: 'Konumu kaydet',
    saving: 'Kaydediliyor',
    saveError: 'Konum kaydedilemedi. Lütfen tekrar deneyin.',
    waitError: 'Konumunuzu tekrar değiştirmek için bekleme süresi dolmalı.',
  },
  locationSettings: {
    title: 'Konum',
    waitWarning: 'Konum değişikliği için 30 günlük bekleme kuralı vardır. Kalan gün: {days}.',
    lead: 'Yerel akışınızın il ve ilçe kapsamını buradan görebilirsiniz.',
    currentTitle: 'Mevcut Konum',
    empty: 'Henüz konum seçilmedi.',
    policyNote:
      'Konum değişiklikleri platform güvenliği nedeniyle yönetici onayından sonra uygulanır.',
    pendingTitle: 'Konum değişikliği talebin inceleniyor.',
    pendingLead: 'Talebin sonuçlanana kadar mevcut konumun kullanılmaya devam eder.',
    currentLabel: 'Mevcut',
    requestedLabel: 'Talep edilen',
    statusLabel: 'Durum',
    pendingStatus: 'İnceleniyor',
    requestDateLabel: 'Talep tarihi',
    changeTitle: 'Yeni konum talebi',
    newProvinceLabel: 'Yeni İl',
    newDistrictLabel: 'Yeni İlçe',
    submit: 'Konum Değişikliği Talebi Gönder',
    saving: 'Gönderiliyor',
    success: 'Konum değişikliği talebin gönderildi.',
    cancel: 'Talebi İptal Et',
    cancelling: 'İptal ediliyor',
    cancelled: 'Konum değişikliği talebin iptal edildi.',
    loadError: 'Konum değişikliği talebi yüklenemedi.',
    pendingError: 'Zaten incelenen bir konum değişikliği talebin var.',
    sameLocationError: 'Yeni konum mevcut konumundan farklı olmalı.',
    cancelError: 'Konum değişikliği talebi iptal edilemedi.',
    relationError: 'Seçilen ilçe bu ile bağlı değil.',
  },
  premiumRail: {
    body: 'Daha fazla grup oluştur, gönderilerine daha fazla görsel ekle.',
    cta: 'Premium’a bak',
    badge: 'Premium',
  },
  states: {
    draft: 'Taslak',
    pending_approval: 'Onay bekliyor',
    pending: 'Bekliyor',
    active: 'Aktif',
    published: 'Yayında',
    approved: 'Onaylandı',
    accepted: 'Kabul edildi',
    rejected: 'Reddedildi',
    changes_requested: 'Düzeltme istendi',
    suspended: 'Askıda',
    banned: 'Yasaklı',
    archived: 'Arşivlendi',
    closed: 'Kapandı',
    cancelled: 'İptal edildi',
    completed: 'Tamamlandı',
    expired: 'Süresi doldu',
    open: 'Açık',
    winner_selected: 'Kazanan seçildi',
    payment_pending: 'Ödeme bekliyor',
    awarded: 'Sonuçlandı',
    payment_defaulted: 'Ödeme yapılmadı',
    failed: 'Sonuçsuz',
    confirmed: 'Onaylı',
    waitlisted: 'Yedek listesinde',
    checked_in: 'Doğrulandı',
    cancelled_by_organizer: 'Organizatör iptal etti',
    cancelled_by_admin: 'Yönetim iptal etti',
    cancelled_by_participant: 'Katılımcı iptal etti',
    submitted: 'Gönderildi',
    withdrawn: 'Geri çekildi',
    disqualified: 'Diskalifiye',
    selected: 'Seçildi',
    not_selected: 'Seçilmedi',
    superseded: 'Yenisiyle değişti',
    revoked: 'İptal edildi',
    removed: 'Çıkarıldı',
    left: 'Ayrıldı',
    deleted: 'Silindi',
    hidden: 'Gizlendi',
    paused: 'Duraklatıldı',
    issued: 'Kullanılmadı',
    redeemed: 'Kullanıldı',
    unused: 'Kullanılmadı',
    running: 'Yayında',
    scheduled: 'Planlandı',
    finished: 'Sona erdi',
    reviewing: 'İnceleniyor',
    resolved: 'Sonuçlandı',
    dismissed: 'İşleme alınmadı',
    spam: 'Spam',
    harassment: 'Taciz',
    hate_speech: 'Nefret söylemi',
    violence: 'Şiddet',
    sexual_content: 'Cinsel içerik',
    fraud: 'Dolandırıcılık',
    privacy: 'Özel hayatın gizliliği',
    illegal: 'Yasa dışı içerik',
    other: 'Diğer',
    no_violation: 'İhlal bulunmadı',
    action_taken: 'İşlem uygulandı',
    duplicate: 'Tekrarlanan bildirim',
    insufficient_context: 'Yeterli bilgi yok',
    warning: 'Uyarı',
    temporary_restriction: 'Geçici kısıtlama',
    suspension: 'Askıya alma',
    permanent_closure: 'Kalıcı kapatma',
    posting: 'Gönderi paylaşma',
    commenting: 'Yorum yapma',
    group_creation: 'Grup oluşturma',
    event_creation: 'Etkinlik oluşturma',
    organization_actions: 'İşletme işlemleri',
    messaging: 'Mesajlaşma',
    user: 'Kullanıcı',
    post: 'Gönderi',
    comment: 'Yorum',
    group: 'Grup',
    event: 'Etkinlik',
    organization_profile: 'İşletme profili',
    ad_campaign: 'Reklam kampanyası',
    story: 'Hikâye',
    showcase_item: 'Vitrin ögesi',
    dm_message: 'Özel mesaj',
    group_chat_message: 'Grup sohbeti mesajı',
    review: 'Değerlendirme',
    showcase: 'Vitrin',
    disabled: 'Devre dışı',
    succeeded: 'Başarılı',
    posted: 'İşlendi',
    reversed: 'Ters kayıt yapıldı',
    created: 'Oluşturuldu',
    provisional: 'Geçici kabul',
    replaced: 'Değiştirildi',
    not_required: 'Gerekli değil',
    authorized: 'Yetkilendirildi',
    paid: 'Ödendi',
    refund_pending: 'İade bekliyor',
    refunded: 'İade edildi',
    province: 'İl',
    district: 'İlçe',
    instant: 'Anlık',
    business: 'İşletme',
    institution: 'Kurum',
    municipality: 'Belediye',
    university: 'Üniversite',
    no_venue: 'Mekânsız',
    direct_venue: 'Doğrudan mekân',
    hosting_offers: 'Ev sahipliği teklifleri',
    sealed_hosting_bid: 'Kapalı teklif',
    platform_admin: 'Platform yönetimi',
  },
  notificationCenter: {
    title: 'Bildirimler',
    lead: 'Arkadaşlık, gönderi ve hesap hareketlerin.',
    types: {
      system_message: 'SosyoSpark sistem mesajı',
      friend_request_received: 'sana arkadaşlık isteği gönderdi',
      friend_request_accepted: 'arkadaşlık isteğini kabul etti',
      post_liked: 'gönderini beğendi',
      post_commented: 'gönderine yorum yaptı',
      post_mentioned: 'bir gönderide senden bahsetti',
      comment_mentioned: 'bir yorumda senden bahsetti',
      group_membership: 'Grup üyeliğin güncellendi',
      event_update: 'Etkinlik bilgisi güncellendi',
      event_reminder: 'Katıldığın bir etkinlik yaklaşıyor',
      organization_approval: 'İşletme başvurun güncellendi',
      ad_approval: 'Reklam kampanyan güncellendi',
      auction_result: 'İhale sonucu açıklandı',
      eft_update: 'Banka transferi talebin güncellendi',
      premium_update: 'Premium üyeliğin güncellendi',
      moderation_update: 'Moderasyon durumun güncellendi',
    },
  },
  shell: {
    myOrganizations: 'İşletme Yönetimi',
    adminConsole: 'Yönetim',
    manageSection: 'Yönetim',
    discoverSection: 'Keşfet',
    accountSection: 'Hesap',
    composeCta: 'Paylaşım yap',
    notificationsTitle: 'Bildirimler',
    notificationsEmpty: 'Yeni bildirim yok.',
    markAllRead: 'Tümünü okundu işaretle',
    markRead: 'Okundu işaretle',
    unread: 'Okunmamış',
    viewAll: 'Tümünü gör',
    storiesTitle: 'Hikâyeler',
    addStory: 'Hikâye ekle',
    peopleYouMayKnow: 'Tanıdıkların olabilir',
    peopleEmpty: 'Şu an önerilecek kişi yok.',
    upcomingEventsEmpty: 'Yaklaşan etkinlik yok.',
    activeEventsEmpty: 'Aktif etkinlik yok.',
    suggestedGroupsEmpty: 'Önerilecek grup yok.',
    adSlot1: 'Reklam Alanı 1',
    adSlot2: 'Reklam Alanı 2',
    adSlotEmpty: 'Şu anda aktif reklam bulunmuyor',
    memberCount: 'üye',
    retry: 'Tekrar dene',
    loading: 'Yükleniyor',
    errorTitle: 'İçerik yüklenemedi',
    errorBody: 'Bağlantı sorunları geçici olabilir. Birazdan tekrar deneyin.',
    forbiddenTitle: 'Bu alana erişiminiz yok',
    forbiddenBody: 'Bu bölüm hesabınızın yetkisi dışında.',
    notFoundTitle: 'İçerik bulunamadı',
    notFoundBody: 'Aradığınız içerik kaldırılmış veya adresi değişmiş olabilir.',
    cancel: 'Vazgeç',
    close: 'Kapat',
    save: 'Kaydet',
    saving: 'Kaydediliyor',
    delete: 'Sil',
    remove: 'Kaldır',
    confirm: 'Onayla',
    edit: 'Düzenle',
    back: 'Geri',
    more: 'Diğer işlemler',
    sponsored: 'Sponsorlu',
    premiumBadge: 'Premium üye',
    deletePostTitle: 'Gönderi silinsin mi?',
    deletePostBody: 'Bu gönderi akışından kaldırılır. Bu işlem geri alınamaz.',
    sharePost: 'Paylaş',
    reasonLabel: 'Gerekçe',
    optionalReason: 'İsteğe bağlı açıklama',
    searchPeople: 'Kişi ara',
    seeProfile: 'Profili gör',
    statusDraft: 'Taslak',
    statusPending: 'Onay bekliyor',
    statusApproved: 'Onaylandı',
    statusRejected: 'Reddedildi',
    statusActive: 'Aktif',
    statusSuspended: 'Askıda',
    statusCancelled: 'İptal edildi',
    statusCompleted: 'Tamamlandı',
    statusExpired: 'Süresi doldu',
    statusWaitlist: 'Bekleme listesi',
    statusPaymentPending: 'Ödeme bekliyor',
    statusScheduled: 'Planlandı',
  },
  showcase: {
    title: 'Kişisel Vitrin',
    myShowcase: 'Vitrinim',
    manageShowcase: 'Vitrinimi Yönet',
    tabShowcase: 'Vitrin',
    emptyTitle: 'Vitrin Henüz Boş',
    emptyDescription: 'Kendi ikinci el veya el emeği ürünlerini vitrininde sergileyebilirsin.',
    emptyProfileShowcase: 'Bu kullanıcının vitrininde henüz sergilenen ürün bulunmuyor.',
    publicProfileOwnerNote:
      'Vitrin ürünlerinizi düzenlemek veya yeni ürün eklemek için yönetim panelini kullanabilirsiniz.',
    createTitle: 'Vitrine Ürün Ekle',
    editTitle: 'Ürünü Düzenle',
    formTitleLabel: 'Ürün Başlığı',
    formTitlePlaceholder: 'Örn: Ahşap El Yapımı Kahve Masası',
    formDescriptionLabel: 'Açıklama',
    formDescriptionPlaceholder: 'Ürünün durumu, hikayesi veya özellikleri hakkında bilgi ver…',
    formPriceLabel: 'Fiyat (TL)',
    formPricePlaceholder: 'Örn: 450',
    formItemTypeLabel: 'Ürün Türü',
    itemTypeSecondHand: 'İkinci El',
    itemTypeHandmade: 'El Emeği / Üretim',
    formDeliveryMethodLabel: 'Teslimat Şekli',
    deliveryHandDelivery: 'Elden Teslim',
    deliveryShipping: 'Kargo',
    formLocationNoteLabel: 'Teslimat / Konum Notu (Opsiyonel)',
    formLocationNotePlaceholder: 'Örn: Muratpaşa içi elden teslim edilebilir',
    imagesLabel: 'Ürün Görselleri (En fazla 5 adet)',
    imagesHint: 'İlk görsel kapak görseli olarak kullanılır.',
    uploadImage: 'Görsel Yükle',
    deleteImage: 'Görseli Sil',
    quotaUsed: '{used} / {max} aktif ürün',
    quotaFull: 'Maksimum aktif ürün sınırına (10) ulaştınız.',
    statusDraft: 'Taslak',
    statusActive: 'Satılık',
    statusReserved: 'Rezerve',
    statusSold: 'Satıldı',
    statusArchived: 'Arşivlendi',
    publishAction: 'Yayına Al',
    reserveAction: 'Rezerve Et',
    soldAction: 'Satıldı Olarak İşaretle',
    archiveAction: 'Arşive Kaldır',
    editAction: 'Düzenle',
    deleteAction: 'Sil',
    contactSeller: 'Satıcıya Mesaj Gönder',
    sellerTitle: 'Vitrin Sahibi',
    productDetails: 'Ürün Detayları',
    messagesTitle: 'Vitrin Mesajları',
    conversationsTitle: 'Vitrin Sohbetleri',
    emptyConversations: 'Henüz vitrin mesajınız yok.',
    messagePlaceholder: 'Mesajınızı yazın…',
    sendMessage: 'Gönder',
    conversationClosedBanner:
      'Bu ürün satıldığı veya arşive alındığı için yeni mesaj gönderilemez.',
    conversationReservedBanner:
      'Bu ürün rezerve edilmiştir. Yalnızca mevcut görüşmeler devam edebilir.',
    premiumRequiredTitle: 'Premium Üyelik Gerekli',
    premiumRequiredDescription:
      'Kişisel vitrin oluşturmak ve ürün satışı yapmak için Premium üye olmalısınız.',
    premiumGraceBanner:
      'Premium süreniz dolmuştur. Mevcut ürünleriniz 7 gün boyunca görünür kalacaktır ancak yeni işlem yapılamaz.',
    prohibitedContentError: 'Ürün içeriği SosyoSpark Kişisel Vitrin kurallarına uygun değildir.',
    imageLimitError: 'En fazla 5 görsel yükleyebilirsiniz.',
    priceRequired: 'Lütfen geçerli bir fiyat girin.',
    titleRequired: 'Lütfen bir ürün başlığı girin.',
    descriptionRequired: 'Lütfen ürün açıklaması girin.',
    loadError: 'Vitrin içeriği yüklenemedi.',
    submitError: 'İşlem tamamlanamadı.',
  },
};

const en: Messages = {
  brandName: 'SosyoSpark',
  brandTagline: 'Local social connection',
  skipToContent: 'Skip to content',
  locationLabel: 'Location',
  searchLabel: 'Search',
  searchPlaceholder: 'Search…',
  notificationsLabel: 'Notifications',
  profileMenuLabel: 'Profile menu',
  previewNotice: 'Once a location is selected, your local feed opens here.',
  pageTitle: 'Home',
  pageLead: 'Choose a province and district to join the local network.',
  districtScope: 'District scope',
  feedPreviewTitle: 'Home feed',
  emptyFeedTitle: 'No posts yet',
  emptyFeedDescription: 'Posts from your city will appear here.',
  feed: {
    title: 'Home feed',
    placeholder: 'What is happening around you?',
    scopeLabel: 'Scope',
    scopeDistrict: 'District',
    scopeProvince: 'Province',
    visibilityLabel: 'Visibility',
    visibilityPublic: 'Public',
    visibilitySameCity: 'Same city',
    visibilityFriends: 'Friends only',
    friendsBadge: 'Friends only',
    businessBadge: 'Business',
    boostedBadge: 'Featured',
    addImages: 'Add images',
    addPhoto: 'Photo',
    addVideo: 'Video',
    addEmoji: 'Emoji',
    videoUnavailable: 'Video posts are not supported by the current media pipeline yet.',
    videoTooLong: 'Video can be at most 3 minutes long.',
    tagFriend: 'Tag friends',
    tagBusiness: 'Tag a business',
    tagSearchPlaceholder: 'Search',
    tagOptionsLoading: 'Loading options',
    tagOptionsEmpty: 'No eligible results found.',
    removeTag: 'Remove tag',
    taggedWith: 'with',
    taggedBusinessAt: 'at',
    removeImage: 'Remove',
    uploading: 'Uploading',
    mediaError: 'Image could not be uploaded.',
    fileTooLarge: 'The file is too large. At most {size}.',
    contentRequired: 'Add text or at least one image.',
    submit: 'Post',
    submitting: 'Posting',
    submitError: 'Post could not be created.',
    loadError: 'Feed could not be loaded.',
    retry: 'Retry',
    emptyDescription: 'You can make the first post.',
    emptyDescriptionLocked: 'Posts from your city will appear here.',
    loadMore: 'Load more',
    loadingMore: 'Loading',
    loading: 'Feed loading',
    delete: 'Delete',
    report: 'Report',
    deleteConfirm: 'Delete this post?',
    deleteError: 'Post could not be deleted.',
    like: 'Like',
    unlike: 'Unlike',
    likeError: 'Like could not be updated.',
    save: 'Save',
    saved: 'Saved',
    unsave: 'Remove from saved',
    showComments: 'Comments',
    hideComments: 'Hide comments',
    commentsLabel: 'Comments',
    commentsLoading: 'Loading comments',
    commentsLoadError: 'Comments could not be loaded.',
    commentsEmpty: 'No comments yet.',
    loadMoreComments: 'Load more comments',
    commentPlaceholder: 'Write a comment',
    commentRequired: 'Comment cannot be empty.',
    commentSubmit: 'Comment',
    commentSubmitting: 'Posting',
    commentSubmitError: 'Comment could not be posted.',
    editComment: 'Edit',
    saveComment: 'Save',
    cancelComment: 'Cancel',
    deleteComment: 'Delete',
    commentUpdateError: 'Comment could not be updated.',
    commentDeleteError: 'Comment could not be deleted.',
    repostLabel: 'Repost',
    repostUnavailable: 'This content is no longer available.',
    pollVotes: 'votes',
    pollClosed: 'poll closed',
    pollToggle: 'Poll',
    pollOption: 'Option',
    pollAddOption: 'Add option',
    pollRemoveOption: 'Remove last option',
    lockedTitle: 'Be present at an event to post',
    lockedBody:
      'To post in the city feed, say I’m here at a SosyoSpark event or have your attendance verified. Joining alone is not enough.',
    lockedCta: 'Browse events',
    checkingTitle: 'Checking your posting access',
    checkingBody: 'This takes just a moment.',
    composerOpen: 'What would you like to share?',
    composeTitle: 'Create post',
    composeSelectEvent: 'Event to post about:',
    composeSelectInterest: 'Free post',
    composeScrollPrevious: 'Previous interests',
    composeScrollNext: 'Next interests',
    composeInterestSetup: 'Select an interest in your profile to publish a free post.',
    composeManageInterests: 'Manage interests',
    composeInterestBack: 'Change interest',
    composeInterestPlaceholder: 'What would you like to share about this interest?',
    composeRemainingPosts: '{remaining} / {max} posts left',
    composeRemainingInterestPosts:
      '{remaining} / {max} interest posts left · resets at 03:00 Türkiye time',
    composeRemainingFeed: '{remaining} / {max} Home Feed posts left',
    composeShowInFeed: 'Also show in Home Feed',
    composeFeedQuotaUsed: 'You have used both Home Feed posts for this event.',
    composeWindowHint: 'Posting rights can be used for 3 days after the event ends.',
    composeEmptyTitle: 'Be present at an event to post',
    composeEmptyBody:
      'You can post after saying I’m here at an event or when your attendance is verified.',
    composeBack: 'Change event',
    composePlaceholder: 'What would you like to share about today’s event?',
    composeOpen: 'Create post',
    eventPostsTitle: 'Posts',
    eventPostsEmpty: 'No posts for this event yet.',
    storyUploading: 'Uploading story',
    storyQuota: '{active} / {max} active stories',
    storyLimitReached:
      'You can share at most 5 active stories. You can share again after one expires.',
    storyVideoTooLong: 'Story videos can be at most 15 seconds long.',
    storyNext: 'Next story',
    storyPrevious: 'Previous story',
    storyDelete: 'Delete story',
    storyDeleteError: 'The story could not be deleted.',
    storyLike: 'Like',
    storyUnlike: 'Remove like',
    storySave: 'Save',
    storyUnsave: 'Remove from saved',
    storyShare: 'Send as message',
    storyShareTitle: 'Share Story',
    storySharePrompt: 'Enter the username of the person you want to send it to:',
    storyShareSend: 'Send',
    storyShareCancel: 'Cancel',
    storyShareSent: 'Story sent as a message.',
    storyShareError: 'The story could not be shared.',
    storyLikeError: 'The like action failed.',
    storySaveError: 'The save action failed.',
    storyArchiveTitle: 'Past Stories',
    storyArchiveEmpty: 'No archived stories yet.',
    storyArchiveCount: '{count} stories',
    postDetailTitle: 'Post',
    postNotFound: 'Post not found',
    postNotFoundLead: 'This content may have been deleted or is outside your location scope.',
  },
  infraStatusTitle: 'Infrastructure status',
  infraLoading: 'Loading',
  infraReady: 'Ready',
  infraUnavailable: 'Temporarily unavailable',
  upcomingEventsTitle: 'Upcoming events',
  activeEventsTitle: 'Active events',
  suggestedGroupsTitle: 'Suggested groups',
  offlineTitle: 'You are offline',
  offlineDescription:
    'No internet connection. The app shell can open offline; live data is unavailable.',
  offlineBackHome: 'Back to preview',
  closeLabel: 'Close',
  mainNavLabel: 'Main navigation',
  mobileNavLabel: 'Mobile navigation',
  desktopNav: {
    home: 'Home',
    friends: 'Friends',
    groups: 'Groups',
    events: 'Events',
    organizations: 'Businesses',
    pharmacies: 'Duty pharmacies',
    publicNews: 'News',
    campaigns: 'Campaigns',
    explore: 'Explore',
    saved: 'Saved',
    messages: 'Messages',
    auctions: 'Auctions',
    wallet: 'Wallet',
    premium: 'Premium',
    notifications: 'Notifications',
    profile: 'Profile',
    settings: 'Settings',
  },
  mobileNav: {
    home: 'Home',
    explore: 'Explore',
    create: 'Post',
    events: 'Events',
    profile: 'Profile',
  },
  a11y: {
    openSearch: 'Open search',
    openNotifications: 'Open notifications',
    openProfileMenu: 'Open profile menu',
    brandMark: 'SosyoSpark brand mark',
    switchToDarkTheme: 'Switch to dark theme',
    switchToLightTheme: 'Switch to light theme',
  },
  emailVerification: {
    title: 'Verify your email address',
    lead: 'Verify your email address to keep your SosyoSpark account secure.',
    verifying: 'Verifying your email address…',
    verified: 'Your email address has been verified successfully.',
    invalidLink: 'This verification link is invalid or has expired.',
    pendingNote: 'Open the link we sent to your email to start using your account.',
    emailLabel: 'Email address',
    resendButton: 'Request a new verification email',
    resendError: 'The request could not be completed right now. Please try again later.',
    loginButton: 'Log in',
    backToLogin: 'Back to login',
  },
  auth: {
    experienceTitle: 'Your neighborhood social feed',
    experienceBody:
      'People, groups, and local moments come together in one calm, trusted community space.',
    experienceStatPeople: 'Neighbors',
    experienceStatPlaces: 'Local places',
    experienceStatEvents: 'Events',
    loginTitle: 'Log in',
    loginLead: 'Sign in to continue with your local community.',
    loginSubmit: 'Log in',
    registerTitle: 'Create account',
    registerLead: 'Join SosyoSpark and discover your neighborhood.',
    registerSubmit: 'Create account',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    usernameLabel: 'Username',
    usernameHint: '3–32 characters; letters, numbers, . _ -',
    firstNameLabel: 'First name',
    lastNameLabel: 'Last name',
    birthDateLabel: 'Date of birth',
    hideLastNameLabel: 'Hide my last name',
    passwordHint: 'At least 10 characters, one letter and one number',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    termsPrefix: 'I accept the',
    termsLink: 'Terms of use',
    privacyPrefix: 'I accept the',
    privacyLink: 'Privacy policy',
    goToRegister: 'Create an account',
    goToLogin: 'I already have an account',
    logout: 'Log out',
    loginLink: 'Log in',
    profileLink: 'Profile',
    securityLink: 'Security',
    socialComingSoon: 'Sign in with Google or Apple is coming soon.',
    errorGeneric: 'Something went wrong. Please try again.',
    errorValidation: 'Please check the form.',
    errorInvalidCredentials: 'Incorrect email or password.',
    errorAccountUnavailable: 'This account is unavailable.',
    errorEmailTaken: 'This email is already registered.',
    errorEmailInvalid: 'Enter a valid email address, for example name@example.com.',
    errorUsernameTaken: 'This username is taken.',
    errorUsernameReserved: 'This username cannot be used. Please choose another username.',
    errorUnderage: 'You must be at least 18 years old to register on SosyoSpark.',
    errorConsentRequired: 'Consent is required to continue.',
    errorBirthDateInvalid: 'Enter a valid date of birth.',
    errorPasswordTooShort: 'Password must be at least 10 characters.',
    errorPasswordTooLong: 'Password must be at most 128 characters.',
    errorPasswordLetterRequired: 'Password must include at least one letter.',
    errorPasswordNumberRequired: 'Password must include at least one number.',
    errorRateLimited: 'Too many attempts. Please try again later.',
    errorForbiddenOrigin: 'Request rejected.',
    errorCaptchaRequired: 'A security check is required. Please reload the page and try again.',
    errorCaptchaFailed:
      'The security check could not be completed. Please reload the page and try again.',
    errorCaptchaUnavailable:
      'The security check is unavailable right now. Please try again in a few minutes.',
  },
  profile: {
    title: 'Profile',
    editTitle: 'Edit profile',
    editLead: 'Update your display name and profile details.',
    coverEyebrow: 'Social profile',
    bioEmpty: 'No bio added yet.',
    profileSummary: 'Your visible profile details in the local community.',
    accountDetailsTitle: 'Account details',
    quickActionsTitle: 'Profile actions',
    emailLabel: 'Email',
    memberSinceLabel: 'Member since',
    hideLastNameLabel: 'Last name hidden',
    bioLabel: 'Bio',
    bioHint: 'Up to 500 characters',
    interestsLabel: 'My interests',
    interestsHint:
      'Choose as many interests as you like. Required interests are added automatically and cannot be removed.',
    selectAllInterests: 'Select all interests',
    allInterestsSelected: 'All selected',
    clearInterests: 'Clear choices',
    optionalInterests: 'optional choices',
    finishInterests: 'Finish with my choices',
    clearInterestCategory: 'Clear this category and skip',
    interestsLoading: 'Loading interests…',
    interestsRequired: 'Select at least one interest.',
    interestsLoadError: 'Interests could not be loaded. Please try again.',
    editLink: 'Edit',
    securityLink: 'Security settings',
    locationLink: 'Location settings',
    saveSubmit: 'Save',
    saveSuccess: 'Profile updated.',
    uploadSuccess: 'Image uploaded successfully.',
    backToProfile: 'Back to profile',
    yes: 'Yes',
    no: 'No',
  },
  social: {
    friendsTitle: 'Friends',
    requestsTitle: 'Friend requests',
    incomingTitle: 'Incoming requests',
    outgoingTitle: 'Outgoing requests',
    emptyFriends: 'No friends yet.',
    emptyIncoming: 'No incoming requests.',
    emptyOutgoing: 'No outgoing requests.',
    sendRequest: 'Send friend request',
    cancelRequest: 'Cancel request',
    accept: 'Accept',
    reject: 'Reject',
    removeFriend: 'Remove friend',
    sendMessage: 'Send message',
    block: 'Block',
    unblock: 'Unblock',
    mute: 'Mute',
    unmute: 'Unmute',
    friends: 'Friends',
    friendCount: 'friends',
    memberSince: 'Member since',
    location: 'Location',
    privateProfile: 'Only limited information is visible on this profile.',
    loading: 'Loading',
    error: 'Action could not be completed.',
    friendsLead: 'Your friends, requests, and new people.',
    requestsLead: 'Incoming and outgoing friend requests.',
    discoverTitle: 'Discover people',
    discoverLead: 'Search by username or name.',
    searchPlaceholder: 'Search people',
    searchHint: 'Type at least 2 characters to search.',
    searchEmpty: 'No people matched this search.',
    aboutTitle: 'About',
    friendsPreviewTitle: 'Friends',
    viewAllFriends: 'View all',
    pendingLabel: 'Request sent',
    friendLabel: 'Friend',
    blockedNote: 'You blocked this person. Their content stays hidden from you.',
    mutedNote: 'This person is muted. Their posts stay out of your feed.',
    profileNotFound: 'This user could not be found.',
    friendsPrivate: "This person's friend list is private.",
    postsTitle: 'Posts',
    postsEmpty: 'This user has no posts visible here.',
    postsEmptyOwn: 'Your event posts will appear here.',
    nearbyPeople: 'People nearby',
    sameDistrict: 'Same district',
    surroundingArea: 'Surrounding area',
    sameProvince: 'Same province',
    eventCoattendees: 'People from events I joined',
    sharedEvent: 'You both joined {title}',
    emptyDiscover: 'No people match this filter.',
    tabPosts: 'Posts',
    tabAbout: 'About',
    tabFriends: 'Friends',
    tabEvents: 'Events joined',
    tabGroups: 'Groups',
    tabStories: 'Stories',
    tabInterests: 'Interests',
    emptyProfileStories: 'No archived stories yet.',
    emptyProfileInterests: 'No interests selected yet.',
    interestsTitle: 'Interests',
    badgesTitle: 'Badges',
    badgesEmpty: 'No badges yet.',
    badgeEarned: 'Earned: {date}',
    mutualFriends: '{n} mutual friends',
    sharedGroups: '{n} groups in common',
    sharedEventNamed: 'You both joined {title}',
    sharedEvents: '{n} events in common',
    friendsAttending: '{n} friends are going',
    friendsInGroup: '{n} friends in this group',
    emptyProfileEvents: 'No published events joined yet.',
    emptyProfileGroups: 'No visible group memberships yet.',
    attendedLabel: 'Attended',
    verifiedAttendanceLabel: 'Verified attendance',
  },
  explore: {
    title: 'Explore',
    lead: 'Discover people, events and communities in your city.',
    all: 'All',
    people: 'People',
    events: 'Events',
    groups: 'Groups',
    businesses: 'Businesses',
    campaigns: 'Campaigns',
    empty: 'Nothing to discover in this category yet.',
    error: 'Discover could not be loaded.',
    nearbyPeople: 'People nearby',
    upcomingEvents: 'Events for you',
    nearbyGroups: 'Groups you might like',
    nearbyBusinesses: 'Businesses in your city',
    nearbyCampaigns: 'Active campaigns',
    addFriend: 'Add friend',
    viewAll: 'See all',
    emptyPeople: 'No people to suggest nearby yet.',
    emptyEvents: 'No events to suggest right now.',
    emptyGroups: 'No groups to suggest yet.',
    emptyBusinesses: 'No businesses to discover in your city yet.',
    emptyCampaigns: 'No active campaigns right now.',
    sameDistrict: 'Same district',
    sameCity: 'Same city',
    viewProfile: 'View profile',
    viewEvent: 'View details',
    joinEvent: 'Join',
    joinedEvent: 'Going',
    joinWaitlist: 'Join waitlist',
    activeCampaign: 'Active campaign',
  },
  saved: {
    title: 'Saved',
    lead: 'Posts, events, groups, businesses and campaigns you saved.',
    all: 'All',
    posts: 'Posts',
    events: 'Events',
    groups: 'Groups',
    businesses: 'Businesses',
    campaigns: 'Campaigns',
    empty: 'You have not saved anything yet.',
    error: 'Saved items could not be loaded.',
    save: 'Save',
    saved: 'Saved',
    unsave: 'Remove',
  },
  calendar: {
    title: 'My calendar',
    lead: 'Events you joined, as an agenda and a month view.',
    viewCalendar: 'Calendar',
    viewList: 'List',
    today: 'Today',
    week: 'This week',
    upcoming: 'Upcoming',
    past: 'Past',
    empty: 'You have no joined events in this range.',
    error: 'Calendar could not be loaded.',
    open: 'Go to my calendar',
    going: 'Going ✓',
    here: 'I’m here 👋',
    attended: 'You went',
    verified: 'Verified ✓',
  },
  groups: {
    title: 'Groups',
    lead: 'Discover public local groups available in your location.',
    create: 'Create group',
    createTitle: 'Create group',
    mine: 'My groups',
    manage: 'Manage',
    name: 'Group name',
    description: 'Description',
    category: 'Category',
    allCategories: 'All categories',
    scope: 'Scope',
    scopeDistrict: 'District',
    scopeProvince: 'Province',
    save: 'Save',
    saving: 'Saving',
    createdDraft: 'The group was created as a draft. You can submit it for approval.',
    empty: 'No active groups are available for your location.',
    emptyMine: 'You have not joined a group yet.',
    join: 'Join',
    leave: 'Leave',
    openChat: 'Open chat',
    submit: 'Submit for approval',
    members: 'Members',
    posts: 'Posts',
    emptyPosts: 'No posts in this group yet.',
    postPlaceholder: 'Share with the group',
    post: 'Post',
    likes: 'likes',
    comments: 'comments',
    makeModerator: 'Make moderator',
    remove: 'Remove',
    error: 'Group action could not be completed.',
    loadError: 'Your groups could not be loaded.',
    detail: 'View group',
    about: 'About the group',
    membersTitle: 'Members',
    memberSince: 'Joined',
    roleLabels: {
      owner: 'Owner',
      admin: 'Admin',
      moderator: 'Moderator',
      member: 'Member',
    },
    pendingNote: 'This group is waiting for admin approval and becomes public once approved.',
    draftNote: 'This group is still a draft. Only you can see it until you submit it for approval.',
    rejectedNote: 'This group application was rejected.',
    changesNote: 'The admin team requested changes. Update the details and submit again.',
    joinNote: 'Join the group to post in the group feed.',
    spokespersons: 'Group spokespersons',
    spokespersonRole: 'Group spokesperson',
    categoryLabels: {
      'local-life': 'Local life',
      sports: 'Sports',
      culture: 'Culture',
      parents: 'Parents',
      'help-and-solidarity': 'Help and solidarity',
      hobbies: 'Hobbies',
    },
    emptyCategories: 'No group categories are available yet.',
    categoriesLoading: 'Loading categories…',
    tabPosts: 'Posts',
    tabAbout: 'About',
    tabMembers: 'Members',
    tabEvents: 'Events',
    tabChat: 'Chat',
    manageGeneral: 'General',
    manageAppearance: 'Appearance',
    manageMembers: 'Members',
    manageRoles: 'Roles / Admins',
    manageContents: 'Content',
    manageComments: 'Comments',
    manageModeration: 'Moderation',
    manageChannels: 'Channels / Chat',
    manageEvents: 'Events',
    manageSettings: 'Settings',
    avatarLabel: 'Group photo',
    coverLabel: 'Cover image',
    uploadImage: 'Upload',
    changeImage: 'Replace',
    removeImage: 'Remove',
    banned: 'Banned',
    ban: 'Ban',
    unban: 'Remove ban',
    banReason: 'Reason',
    banUntil: 'Expires',
    permanent: 'Permanent',
    temporary: 'Temporary',
    bannedBy: 'Banned by',
    bannedAt: 'Banned on',
    bannedNote: 'You are banned from this group.',
    filterAll: 'All',
    filterAdmins: 'Admins',
    filterModerators: 'Moderators',
    filterMembers: 'Members',
    filterBanned: 'Banned',
    searchMembers: 'Search members',
    makeAdmin: 'Make admin',
    makeMember: 'Make member',
    hideContent: 'Remove',
    moderationReason: 'Moderation reason',
    reported: 'Reports',
    recentActions: 'Recent actions',
    archiveChannel: 'Deactivate channel',
    restoreChannel: 'Reactivate channel',
    createEvent: 'Create event',
    emptyBans: 'No banned members.',
    emptyComments: 'No comments to review.',
    emptyEvents: 'This group has no events yet.',
    emptyModeration: 'No open moderation items.',
  },
  security: {
    title: 'Security',
    lead: 'Change your account password here.',
    cardTitle: 'Password security',
    cardBody: 'A strong, unique password protects your account and local profile.',
    currentPasswordLabel: 'Current password',
    newPasswordLabel: 'New password',
    submit: 'Change password',
    success: 'Your password was updated.',
    errorCurrentInvalid: 'Current password is incorrect.',
    errorReuse: 'New password must differ from the current one.',
  },
  onboarding: {
    locationTitle: 'Choose location',
    locationLead: 'Where are you?',
    welcomeTitle: 'Welcome to SosyoSpark',
    privacyNote:
      'Location determines access to local content and events. Changes require a 30-day wait and administrator approval.',
    localFeedTitle: 'Local feed',
    localFeedBody: 'Your province and district help surface nearby conversations.',
    nearbyTitle: 'Nearby opportunities',
    nearbyBody: 'Events, groups, and businesses become more relevant to you.',
    locationBody: 'Choose your province and district to start your local feed.',
    provinceLabel: 'Province',
    districtLabel: 'District',
    districtPlaceholder: 'Select a province first',
    submit: 'Save location',
    saving: 'Saving',
    saveError: 'Location could not be saved. Please try again.',
    waitError: 'You must wait before changing your location again.',
  },
  locationSettings: {
    title: 'Location',
    waitWarning: 'Location changes require a 30-day waiting period. Days remaining: {days}.',
    lead: 'See the province and district used for your local feed.',
    currentTitle: 'Current Location',
    empty: 'No location selected yet.',
    policyNote: 'Location changes are applied after administrator approval for platform safety.',
    pendingTitle: 'Your location change request is under review.',
    pendingLead: 'Your current location remains active until the request is decided.',
    currentLabel: 'Current',
    requestedLabel: 'Requested',
    statusLabel: 'Status',
    pendingStatus: 'Under review',
    requestDateLabel: 'Requested at',
    changeTitle: 'Request a new location',
    newProvinceLabel: 'New Province',
    newDistrictLabel: 'New District',
    submit: 'Send Location Change Request',
    saving: 'Sending',
    success: 'Your location change request was sent.',
    cancel: 'Cancel Request',
    cancelling: 'Cancelling',
    cancelled: 'Your location change request was cancelled.',
    loadError: 'The location change request could not be loaded.',
    pendingError: 'You already have a location change request under review.',
    sameLocationError: 'The new location must differ from your current location.',
    cancelError: 'The location change request could not be cancelled.',
    relationError: 'The selected district does not belong to this province.',
  },
  premiumRail: {
    body: 'Create more groups and attach more images to your posts.',
    cta: 'See Premium',
    badge: 'Premium',
  },
  states: {
    draft: 'Draft',
    pending_approval: 'Pending approval',
    pending: 'Pending',
    active: 'Active',
    published: 'Published',
    approved: 'Approved',
    accepted: 'Accepted',
    rejected: 'Rejected',
    changes_requested: 'Changes requested',
    suspended: 'Suspended',
    banned: 'Banned',
    archived: 'Archived',
    closed: 'Closed',
    cancelled: 'Cancelled',
    completed: 'Completed',
    expired: 'Expired',
    open: 'Open',
    winner_selected: 'Winner selected',
    payment_pending: 'Payment pending',
    awarded: 'Awarded',
    payment_defaulted: 'Payment defaulted',
    failed: 'Failed',
    confirmed: 'Confirmed',
    waitlisted: 'Waitlisted',
    checked_in: 'Verified',
    cancelled_by_organizer: 'Cancelled by organizer',
    cancelled_by_admin: 'Cancelled by admin',
    cancelled_by_participant: 'Cancelled by participant',
    submitted: 'Submitted',
    withdrawn: 'Withdrawn',
    disqualified: 'Disqualified',
    selected: 'Selected',
    not_selected: 'Not selected',
    superseded: 'Superseded',
    revoked: 'Revoked',
    removed: 'Removed',
    left: 'Left',
    deleted: 'Deleted',
    hidden: 'Hidden',
    paused: 'Paused',
    issued: 'Unused',
    redeemed: 'Redeemed',
    unused: 'Unused',
    running: 'Running',
    scheduled: 'Scheduled',
    finished: 'Finished',
    reviewing: 'Under review',
    resolved: 'Resolved',
    dismissed: 'Dismissed',
    spam: 'Spam',
    harassment: 'Harassment',
    hate_speech: 'Hate speech',
    violence: 'Violence',
    sexual_content: 'Sexual content',
    fraud: 'Fraud',
    privacy: 'Privacy violation',
    illegal: 'Illegal content',
    other: 'Other',
    no_violation: 'No violation',
    action_taken: 'Action taken',
    duplicate: 'Duplicate report',
    insufficient_context: 'Not enough context',
    warning: 'Warning',
    temporary_restriction: 'Temporary restriction',
    suspension: 'Suspension',
    permanent_closure: 'Permanent closure',
    posting: 'Posting',
    commenting: 'Commenting',
    group_creation: 'Group creation',
    event_creation: 'Event creation',
    organization_actions: 'Organization actions',
    messaging: 'Messaging',
    user: 'User',
    post: 'Post',
    comment: 'Comment',
    group: 'Group',
    event: 'Event',
    organization_profile: 'Organization profile',
    ad_campaign: 'Ad campaign',
    story: 'Story',
    showcase_item: 'Showcase item',
    dm_message: 'Direct message',
    group_chat_message: 'Group chat message',
    review: 'Review',
    showcase: 'Showcase',
    disabled: 'Disabled',
    succeeded: 'Succeeded',
    posted: 'Posted',
    reversed: 'Reversed',
    created: 'Created',
    provisional: 'Provisional',
    replaced: 'Replaced',
    not_required: 'Not required',
    authorized: 'Authorized',
    paid: 'Paid',
    refund_pending: 'Refund pending',
    refunded: 'Refunded',
    province: 'Province',
    district: 'District',
    instant: 'Instant',
    business: 'Business',
    institution: 'Institution',
    municipality: 'Municipality',
    university: 'University',
    no_venue: 'No venue',
    direct_venue: 'Direct venue',
    hosting_offers: 'Hosting offers',
    sealed_hosting_bid: 'Sealed bid',
    platform_admin: 'Platform admin',
  },
  notificationCenter: {
    title: 'Notifications',
    lead: 'Friendship, post, and account activity.',
    types: {
      system_message: 'SosyoSpark system message',
      friend_request_received: 'sent you a friend request',
      friend_request_accepted: 'accepted your friend request',
      post_liked: 'liked your post',
      post_commented: 'commented on your post',
      post_mentioned: 'mentioned you in a post',
      comment_mentioned: 'mentioned you in a comment',
      group_membership: 'Your group membership changed',
      event_update: 'An event was updated',
      event_reminder: 'An event you joined is coming up',
      organization_approval: 'Your organization application was updated',
      ad_approval: 'Your ad campaign was updated',
      auction_result: 'An auction result was published',
      eft_update: 'Your bank transfer request was updated',
      premium_update: 'Your Premium membership was updated',
      moderation_update: 'Your moderation status was updated',
    },
  },
  shell: {
    myOrganizations: 'Business management',
    adminConsole: 'Admin',
    manageSection: 'Management',
    discoverSection: 'Discover',
    accountSection: 'Account',
    composeCta: 'Create post',
    notificationsTitle: 'Notifications',
    notificationsEmpty: 'No new notifications.',
    markAllRead: 'Mark all as read',
    markRead: 'Mark as read',
    unread: 'Unread',
    viewAll: 'View all',
    storiesTitle: 'Stories',
    addStory: 'Add story',
    peopleYouMayKnow: 'People you may know',
    peopleEmpty: 'No suggestions right now.',
    upcomingEventsEmpty: 'No upcoming events.',
    activeEventsEmpty: 'No active events.',
    suggestedGroupsEmpty: 'No group suggestions.',
    adSlot1: 'Ad slot 1',
    adSlot2: 'Ad slot 2',
    adSlotEmpty: 'No active advertisement right now',
    memberCount: 'members',
    retry: 'Try again',
    loading: 'Loading',
    errorTitle: 'Could not load content',
    errorBody: 'This may be temporary. Please try again in a moment.',
    forbiddenTitle: 'You do not have access',
    forbiddenBody: 'This section is outside your account permissions.',
    notFoundTitle: 'Content not found',
    notFoundBody: 'It may have been removed or the address has changed.',
    cancel: 'Cancel',
    close: 'Close',
    save: 'Save',
    saving: 'Saving',
    delete: 'Delete',
    remove: 'Remove',
    confirm: 'Confirm',
    edit: 'Edit',
    back: 'Back',
    more: 'More actions',
    sponsored: 'Sponsored',
    premiumBadge: 'Premium member',
    deletePostTitle: 'Delete this post?',
    deletePostBody: 'The post will be removed from the feed. This cannot be undone.',
    sharePost: 'Share',
    reasonLabel: 'Reason',
    optionalReason: 'Optional note',
    searchPeople: 'Search people',
    seeProfile: 'View profile',
    statusDraft: 'Draft',
    statusPending: 'Pending approval',
    statusApproved: 'Approved',
    statusRejected: 'Rejected',
    statusActive: 'Active',
    statusSuspended: 'Suspended',
    statusCancelled: 'Cancelled',
    statusCompleted: 'Completed',
    statusExpired: 'Expired',
    statusWaitlist: 'Waitlist',
    statusPaymentPending: 'Payment pending',
    statusScheduled: 'Scheduled',
  },
  showcase: {
    title: 'Personal Showcase',
    myShowcase: 'My Showcase',
    manageShowcase: 'Manage My Showcase',
    tabShowcase: 'Showcase',
    emptyTitle: 'Showcase is Empty',
    emptyDescription: 'Showcase your secondhand or handmade items on your profile.',
    emptyProfileShowcase: 'This user has no showcase items yet.',
    publicProfileOwnerNote:
      'You can use the management panel to edit your showcase items or add new ones.',
    createTitle: 'Add Showcase Item',
    editTitle: 'Edit Item',
    formTitleLabel: 'Item Title',
    formTitlePlaceholder: 'e.g. Handcrafted Wooden Coffee Table',
    formDescriptionLabel: 'Description',
    formDescriptionPlaceholder: 'Details about the item, its condition or craftsmanship…',
    formPriceLabel: 'Price (TRY)',
    formPricePlaceholder: 'e.g. 450',
    formItemTypeLabel: 'Item Type',
    itemTypeSecondHand: 'Second Hand',
    itemTypeHandmade: 'Handmade / Crafted',
    formDeliveryMethodLabel: 'Delivery Method',
    deliveryHandDelivery: 'Hand Delivery',
    deliveryShipping: 'Shipping',
    formLocationNoteLabel: 'Location / Delivery Note (Optional)',
    formLocationNotePlaceholder: 'e.g. Available for pickup in Muratpaşa',
    imagesLabel: 'Item Photos (Up to 5)',
    imagesHint: 'The first image is used as the cover photo.',
    uploadImage: 'Upload Photo',
    deleteImage: 'Delete Photo',
    quotaUsed: '{used} / {max} active items',
    quotaFull: 'You have reached the maximum active item limit (10).',
    statusDraft: 'Draft',
    statusActive: 'For Sale',
    statusReserved: 'Reserved',
    statusSold: 'Sold',
    statusArchived: 'Archived',
    publishAction: 'Publish',
    reserveAction: 'Reserve',
    soldAction: 'Mark as Sold',
    archiveAction: 'Archive',
    editAction: 'Edit',
    deleteAction: 'Delete',
    contactSeller: 'Message Seller',
    sellerTitle: 'Showcase Owner',
    productDetails: 'Product Details',
    messagesTitle: 'Showcase Messages',
    conversationsTitle: 'Showcase Chats',
    emptyConversations: 'No showcase messages yet.',
    messagePlaceholder: 'Write a message…',
    sendMessage: 'Send',
    conversationClosedBanner: 'This item is sold or archived; no new messages can be sent.',
    conversationReservedBanner: 'This item is reserved. Only ongoing conversations can continue.',
    premiumRequiredTitle: 'Premium Membership Required',
    premiumRequiredDescription: 'You need an active Premium membership to create showcase items.',
    premiumGraceBanner:
      'Your Premium has expired. Your items remain visible for 7 days, but actions are restricted.',
    prohibitedContentError: 'This item content violates SosyoSpark Showcase policies.',
    imageLimitError: 'You can upload up to 5 photos.',
    priceRequired: 'Please enter a valid price.',
    titleRequired: 'Please enter an item title.',
    descriptionRequired: 'Please enter an item description.',
    loadError: 'Showcase could not be loaded.',
    submitError: 'Action could not be completed.',
  },
};

const de: Messages = {
  brandName: 'SosyoSpark',
  brandTagline: 'Lokale soziale Verbindung',
  skipToContent: 'Zum Inhalt springen',
  locationLabel: 'Standort',
  searchLabel: 'Suche',
  searchPlaceholder: 'Suchen…',
  notificationsLabel: 'Benachrichtigungen',
  profileMenuLabel: 'Profilmenü',
  previewNotice: 'Nach Standortwahl öffnet sich hier dein lokaler Feed.',
  pageTitle: 'Startseite',
  pageLead: 'Wähle Provinz und Bezirk, um dem lokalen Netzwerk beizutreten.',
  districtScope: 'Bezirksumfang',
  feedPreviewTitle: 'Startfeed',
  emptyFeedTitle: 'Noch keine Beiträge',
  emptyFeedDescription: 'Beiträge aus deiner Stadt erscheinen hier.',
  feed: {
    title: 'Startfeed',
    placeholder: 'Was passiert in deiner Nähe?',
    scopeLabel: 'Umfang',
    scopeDistrict: 'Bezirk',
    scopeProvince: 'Provinz',
    visibilityLabel: 'Sichtbarkeit',
    visibilityPublic: 'Öffentlich',
    visibilitySameCity: 'Gleiche Stadt',
    visibilityFriends: 'Nur Freunde',
    friendsBadge: 'Nur Freunde',
    businessBadge: 'Unternehmen',
    boostedBadge: 'Hervorgehoben',
    addImages: 'Bilder hinzufügen',
    addPhoto: 'Foto',
    addVideo: 'Video',
    addEmoji: 'Emoji',
    videoUnavailable:
      'Videobeiträge werden von der aktuellen Medien-Pipeline noch nicht unterstützt.',
    videoTooLong: 'Das Video darf höchstens 3 Minuten lang sein.',
    tagFriend: 'Freunde markieren',
    tagBusiness: 'Unternehmen markieren',
    tagSearchPlaceholder: 'Suchen',
    tagOptionsLoading: 'Optionen werden geladen',
    tagOptionsEmpty: 'Keine passenden Ergebnisse gefunden.',
    removeTag: 'Markierung entfernen',
    taggedWith: 'mit',
    taggedBusinessAt: 'bei',
    removeImage: 'Entfernen',
    uploading: 'Wird hochgeladen',
    mediaError: 'Bild konnte nicht hochgeladen werden.',
    fileTooLarge: 'Die Datei ist zu groß. Höchstens {size}.',
    contentRequired: 'Füge Text oder mindestens ein Bild hinzu.',
    submit: 'Posten',
    submitting: 'Wird gepostet',
    submitError: 'Beitrag konnte nicht erstellt werden.',
    loadError: 'Feed konnte nicht geladen werden.',
    retry: 'Erneut versuchen',
    emptyDescription: 'Du kannst den ersten Beitrag erstellen.',
    emptyDescriptionLocked: 'Beiträge aus deiner Stadt erscheinen hier.',
    loadMore: 'Mehr laden',
    loadingMore: 'Wird geladen',
    loading: 'Feed wird geladen',
    delete: 'Löschen',
    report: 'Melden',
    deleteConfirm: 'Diesen Beitrag löschen?',
    deleteError: 'Beitrag konnte nicht gelöscht werden.',
    like: 'Gefällt mir',
    unlike: 'Gefällt mir entfernen',
    likeError: 'Gefällt mir konnte nicht aktualisiert werden.',
    save: 'Speichern',
    saved: 'Gespeichert',
    unsave: 'Gespeichert entfernen',
    showComments: 'Kommentare',
    hideComments: 'Kommentare ausblenden',
    commentsLabel: 'Kommentare',
    commentsLoading: 'Kommentare werden geladen',
    commentsLoadError: 'Kommentare konnten nicht geladen werden.',
    commentsEmpty: 'Noch keine Kommentare.',
    loadMoreComments: 'Mehr Kommentare laden',
    commentPlaceholder: 'Kommentar schreiben',
    commentRequired: 'Kommentar darf nicht leer sein.',
    commentSubmit: 'Kommentieren',
    commentSubmitting: 'Wird gesendet',
    commentSubmitError: 'Kommentar konnte nicht gesendet werden.',
    editComment: 'Bearbeiten',
    saveComment: 'Speichern',
    cancelComment: 'Abbrechen',
    deleteComment: 'Löschen',
    commentUpdateError: 'Kommentar konnte nicht aktualisiert werden.',
    commentDeleteError: 'Kommentar konnte nicht gelöscht werden.',
    repostLabel: 'Repost',
    repostUnavailable: 'Dieser Inhalt ist nicht mehr verfügbar.',
    pollVotes: 'Stimmen',
    pollClosed: 'Umfrage beendet',
    pollToggle: 'Umfrage',
    pollOption: 'Option',
    pollAddOption: 'Option hinzufügen',
    pollRemoveOption: 'Letzte Option entfernen',
    lockedTitle: 'Zum Posten musst du bei einem Event dabei sein',
    lockedBody:
      'Um im Stadt-Feed zu posten, sag „Ich bin da“ bei einer SosyoSpark-Veranstaltung oder lass deine Teilnahme bestätigen. Nur anmelden reicht nicht.',
    lockedCta: 'Veranstaltungen ansehen',
    checkingTitle: 'Posting-Zugang wird geprüft',
    checkingBody: 'Das dauert nur einen Moment.',
    composerOpen: 'Was möchtest du teilen?',
    composeTitle: 'Beitrag erstellen',
    composeSelectEvent: 'Veranstaltung für den Beitrag:',
    composeSelectInterest: 'Freier Beitrag',
    composeScrollPrevious: 'Vorherige Interessen',
    composeScrollNext: 'Nächste Interessen',
    composeInterestSetup: 'Wähle in deinem Profil ein Interesse für einen freien Beitrag aus.',
    composeManageInterests: 'Interessen bearbeiten',
    composeInterestBack: 'Interesse ändern',
    composeInterestPlaceholder: 'Was möchtest du zu diesem Interesse teilen?',
    composeRemainingPosts: '{remaining} / {max} Beiträge übrig',
    composeRemainingInterestPosts:
      '{remaining} / {max} Interessen-Beiträge übrig · täglich ab 03:00 Uhr türkischer Zeit',
    composeRemainingFeed: '{remaining} / {max} Startseiten-Beiträge übrig',
    composeShowInFeed: 'Auch im Startseiten-Feed zeigen',
    composeFeedQuotaUsed: 'Du hast beide Startseiten-Beiträge für diese Veranstaltung genutzt.',
    composeWindowHint: 'Beitragsrechte gelten 3 Tage nach dem Ende der Veranstaltung.',
    composeEmptyTitle: 'Zum Posten musst du bei einem Event dabei sein',
    composeEmptyBody:
      'Du kannst posten, wenn du bei einer Veranstaltung „Ich bin da“ sagst oder deine Teilnahme bestätigt wurde.',
    composeBack: 'Veranstaltung ändern',
    composePlaceholder: 'Was möchtest du über die heutige Veranstaltung teilen?',
    composeOpen: 'Beitrag erstellen',
    eventPostsTitle: 'Beiträge',
    eventPostsEmpty: 'Zu dieser Veranstaltung gibt es noch keine Beiträge.',
    storyUploading: 'Story wird geladen',
    storyQuota: '{active} / {max} aktive Storys',
    storyLimitReached:
      'Du kannst höchstens 5 aktive Storys teilen. Wenn eine abläuft, kannst du wieder teilen.',
    storyVideoTooLong: 'Story-Videos dürfen höchstens 15 Sekunden lang sein.',
    storyNext: 'Nächste Story',
    storyPrevious: 'Vorherige Story',
    storyDelete: 'Story löschen',
    storyDeleteError: 'Die Story konnte nicht gelöscht werden.',
    storyLike: 'Gefällt mir',
    storyUnlike: 'Gefällt mir entfernen',
    storySave: 'Speichern',
    storyUnsave: 'Aus Gespeichert entfernen',
    storyShare: 'Als Nachricht senden',
    storyShareTitle: 'Story teilen',
    storySharePrompt: 'Benutzername des Empfängers eingeben:',
    storyShareSend: 'Senden',
    storyShareCancel: 'Abbrechen',
    storyShareSent: 'Story als Nachricht gesendet.',
    storyShareError: 'Story konnte nicht geteilt werden.',
    storyLikeError: 'Aktion fehlgeschlagen.',
    storySaveError: 'Speichern fehlgeschlagen.',
    storyArchiveTitle: 'Vergangene Storys',
    storyArchiveEmpty: 'Noch keine archivierten Storys.',
    storyArchiveCount: '{count} Storys',
    postDetailTitle: 'Beitrag',
    postNotFound: 'Beitrag nicht gefunden',
    postNotFoundLead: 'Dieser Inhalt wurde gelöscht oder liegt außerhalb deines Standortbereichs.',
  },
  infraStatusTitle: 'Infrastrukturstatus',
  infraLoading: 'Wird geladen',
  infraReady: 'Bereit',
  infraUnavailable: 'Vorübergehend nicht verfügbar',
  upcomingEventsTitle: 'Kommende Veranstaltungen',
  activeEventsTitle: 'Laufende Veranstaltungen',
  suggestedGroupsTitle: 'Vorgeschlagene Gruppen',
  offlineTitle: 'Sie sind offline',
  offlineDescription:
    'Keine Internetverbindung. Die App-Shell kann offline geöffnet werden; Live-Daten sind nicht verfügbar.',
  offlineBackHome: 'Zurück zur Vorschau',
  closeLabel: 'Schließen',
  mainNavLabel: 'Hauptnavigation',
  mobileNavLabel: 'Mobile Navigation',
  desktopNav: {
    home: 'Startseite',
    friends: 'Freunde',
    groups: 'Gruppen',
    events: 'Veranstaltungen',
    organizations: 'Unternehmen',
    pharmacies: 'Notdienstapotheken',
    publicNews: 'Nachrichten',
    campaigns: 'Kampagnen',
    explore: 'Entdecken',
    saved: 'Gespeichert',
    messages: 'Nachrichten',
    auctions: 'Ausschreibungen',
    wallet: 'Wallet',
    premium: 'Premium',
    notifications: 'Benachrichtigungen',
    profile: 'Profil',
    settings: 'Einstellungen',
  },
  mobileNav: {
    home: 'Startseite',
    explore: 'Entdecken',
    create: 'Teilen',
    events: 'Events',
    profile: 'Profil',
  },
  a11y: {
    openSearch: 'Suche öffnen',
    openNotifications: 'Benachrichtigungen öffnen',
    openProfileMenu: 'Profilmenü öffnen',
    brandMark: 'SosyoSpark Markenzeichen',
    switchToDarkTheme: 'Zum dunklen Thema wechseln',
    switchToLightTheme: 'Zum hellen Thema wechseln',
  },
  emailVerification: {
    title: 'E-Mail-Adresse bestätigen',
    lead: 'Bestätige deine E-Mail-Adresse, um dein SosyoSpark-Konto zu schützen.',
    verifying: 'Deine E-Mail-Adresse wird bestätigt…',
    verified: 'Deine E-Mail-Adresse wurde erfolgreich bestätigt.',
    invalidLink: 'Dieser Bestätigungslink ist ungültig oder abgelaufen.',
    pendingNote: 'Öffne den Link, den wir an deine E-Mail gesendet haben, um dein Konto zu nutzen.',
    emailLabel: 'E-Mail-Adresse',
    resendButton: 'Neue Bestätigungs-E-Mail anfordern',
    resendError:
      'Die Anfrage konnte gerade nicht abgeschlossen werden. Bitte versuche es später erneut.',
    loginButton: 'Anmelden',
    backToLogin: 'Zurück zur Anmeldung',
  },
  auth: {
    experienceTitle: 'Ihr sozialer Feed vor Ort',
    experienceBody:
      'Menschen, Gruppen und lokale Momente treffen in einem ruhigen, vertrauenswürdigen Community-Bereich zusammen.',
    experienceStatPeople: 'Nachbarn',
    experienceStatPlaces: 'Lokale Orte',
    experienceStatEvents: 'Events',
    loginTitle: 'Anmelden',
    loginLead: 'Melden Sie sich an, um mit Ihrer lokalen Community fortzufahren.',
    loginSubmit: 'Anmelden',
    registerTitle: 'Registrieren',
    registerLead: 'Treten Sie SosyoSpark bei und entdecken Sie Ihre Nachbarschaft.',
    registerSubmit: 'Konto erstellen',
    emailLabel: 'E-Mail',
    passwordLabel: 'Passwort',
    usernameLabel: 'Benutzername',
    usernameHint: '3–32 Zeichen; Buchstaben, Zahlen, . _ -',
    firstNameLabel: 'Vorname',
    lastNameLabel: 'Nachname',
    birthDateLabel: 'Geburtsdatum',
    hideLastNameLabel: 'Nachnamen ausblenden',
    passwordHint: 'Mindestens 10 Zeichen, ein Buchstabe und eine Zahl',
    showPassword: 'Passwort anzeigen',
    hidePassword: 'Passwort verbergen',
    termsPrefix: 'Ich akzeptiere die',
    termsLink: 'Nutzungsbedingungen',
    privacyPrefix: 'Ich akzeptiere die',
    privacyLink: 'Datenschutzrichtlinie',
    goToRegister: 'Konto erstellen',
    goToLogin: 'Ich habe bereits ein Konto',
    logout: 'Abmelden',
    loginLink: 'Anmelden',
    profileLink: 'Profil',
    securityLink: 'Sicherheit',
    socialComingSoon: 'Anmeldung mit Google oder Apple folgt in Kürze.',
    errorGeneric: 'Etwas ist schiefgelaufen. Bitte erneut versuchen.',
    errorValidation: 'Bitte prüfen Sie das Formular.',
    errorInvalidCredentials: 'E-Mail oder Passwort ist falsch.',
    errorAccountUnavailable: 'Dieses Konto ist nicht verfügbar.',
    errorEmailTaken: 'Diese E-Mail ist bereits registriert.',
    errorEmailInvalid: 'Geben Sie eine gültige E-Mail-Adresse ein, zum Beispiel name@beispiel.de.',
    errorUsernameTaken: 'Dieser Benutzername ist vergeben.',
    errorUsernameReserved:
      'Dieser Benutzername kann nicht verwendet werden. Bitte wählen Sie einen anderen.',
    errorUnderage:
      'Um sich bei SosyoSpark zu registrieren, müssen Sie mindestens 18 Jahre alt sein.',
    errorConsentRequired: 'Zustimmung ist erforderlich.',
    errorBirthDateInvalid: 'Gültiges Geburtsdatum eingeben.',
    errorPasswordTooShort: 'Das Passwort muss mindestens 10 Zeichen lang sein.',
    errorPasswordTooLong: 'Das Passwort darf höchstens 128 Zeichen lang sein.',
    errorPasswordLetterRequired: 'Das Passwort muss mindestens einen Buchstaben enthalten.',
    errorPasswordNumberRequired: 'Das Passwort muss mindestens eine Zahl enthalten.',
    errorRateLimited: 'Zu viele Versuche. Bitte später erneut versuchen.',
    errorForbiddenOrigin: 'Anfrage abgelehnt.',
    errorCaptchaRequired:
      'Eine Sicherheitsprüfung ist erforderlich. Bitte laden Sie die Seite neu und versuchen Sie es erneut.',
    errorCaptchaFailed:
      'Die Sicherheitsprüfung konnte nicht abgeschlossen werden. Bitte laden Sie die Seite neu und versuchen Sie es erneut.',
    errorCaptchaUnavailable:
      'Die Sicherheitsprüfung ist derzeit nicht verfügbar. Bitte versuchen Sie es in einigen Minuten erneut.',
  },
  profile: {
    title: 'Profil',
    editTitle: 'Profil bearbeiten',
    editLead: 'Aktualisieren Sie Anzeigenamen und Profildetails.',
    coverEyebrow: 'Soziales Profil',
    bioEmpty: 'Noch keine Bio hinzugefügt.',
    profileSummary: 'Ihre sichtbaren Profildaten in der lokalen Community.',
    accountDetailsTitle: 'Kontodaten',
    quickActionsTitle: 'Profilaktionen',
    emailLabel: 'E-Mail',
    memberSinceLabel: 'Mitglied seit',
    hideLastNameLabel: 'Nachname ausgeblendet',
    bioLabel: 'Bio',
    bioHint: 'Maximal 500 Zeichen',
    interestsLabel: 'Meine Interessen',
    interestsHint:
      'Wähle beliebig viele Interessen. Pflichtinteressen werden automatisch hinzugefügt und können nicht entfernt werden.',
    selectAllInterests: 'Alle Interessen auswählen',
    allInterestsSelected: 'Alle ausgewählt',
    clearInterests: 'Auswahl löschen',
    optionalInterests: 'freiwillige Auswahlen',
    finishInterests: 'Auswahl übernehmen',
    clearInterestCategory: 'Kategorie leeren und überspringen',
    interestsLoading: 'Interessen werden geladen…',
    interestsRequired: 'Wählen Sie mindestens ein Interesse aus.',
    interestsLoadError: 'Interessen konnten nicht geladen werden. Bitte erneut versuchen.',
    editLink: 'Bearbeiten',
    securityLink: 'Sicherheitseinstellungen',
    locationLink: 'Standorteinstellungen',
    saveSubmit: 'Speichern',
    saveSuccess: 'Profil aktualisiert.',
    uploadSuccess: 'Bild erfolgreich hochgeladen.',
    backToProfile: 'Zurück zum Profil',
    yes: 'Ja',
    no: 'Nein',
  },
  social: {
    friendsTitle: 'Freunde',
    requestsTitle: 'Freundschaftsanfragen',
    incomingTitle: 'Eingehende Anfragen',
    outgoingTitle: 'Ausgehende Anfragen',
    emptyFriends: 'Noch keine Freunde.',
    emptyIncoming: 'Keine eingehenden Anfragen.',
    emptyOutgoing: 'Keine ausgehenden Anfragen.',
    sendRequest: 'Freundschaftsanfrage senden',
    cancelRequest: 'Anfrage abbrechen',
    accept: 'Annehmen',
    reject: 'Ablehnen',
    removeFriend: 'Freund entfernen',
    sendMessage: 'Nachricht senden',
    block: 'Blockieren',
    unblock: 'Blockierung aufheben',
    mute: 'Stummschalten',
    unmute: 'Stummschaltung aufheben',
    friends: 'Freunde',
    friendCount: 'Freunde',
    memberSince: 'Mitglied seit',
    location: 'Standort',
    privateProfile: 'Auf diesem Profil sind nur begrenzte Informationen sichtbar.',
    loading: 'Wird geladen',
    error: 'Aktion konnte nicht abgeschlossen werden.',
    friendsLead: 'Deine Freunde, Anfragen und neue Kontakte.',
    requestsLead: 'Eingehende und ausgehende Freundschaftsanfragen.',
    discoverTitle: 'Personen entdecken',
    discoverLead: 'Nach Benutzername oder Name suchen.',
    searchPlaceholder: 'Personen suchen',
    searchHint: 'Gib mindestens 2 Zeichen ein.',
    searchEmpty: 'Keine Personen für diese Suche gefunden.',
    aboutTitle: 'Über',
    friendsPreviewTitle: 'Freunde',
    viewAllFriends: 'Alle ansehen',
    pendingLabel: 'Anfrage gesendet',
    friendLabel: 'Freund',
    blockedNote: 'Du hast diese Person blockiert. Ihre Inhalte bleiben verborgen.',
    mutedNote: 'Diese Person ist stummgeschaltet. Beiträge erscheinen nicht in deinem Feed.',
    profileNotFound: 'Dieser Benutzer wurde nicht gefunden.',
    friendsPrivate: 'Die Freundesliste dieser Person ist privat.',
    postsTitle: 'Beiträge',
    postsEmpty: 'Dieser Benutzer hat hier keine sichtbaren Beiträge.',
    postsEmptyOwn: 'Deine Event-Beiträge erscheinen hier.',
    nearbyPeople: 'In der Nähe',
    sameDistrict: 'Gleicher Bezirk',
    surroundingArea: 'Umgebung',
    sameProvince: 'Gleiche Provinz',
    eventCoattendees: 'Teilnehmer meiner Veranstaltungen',
    sharedEvent: 'Ihr habt gemeinsam an {title} teilgenommen',
    emptyDiscover: 'Keine Personen passen zu diesem Filter.',
    tabPosts: 'Beiträge',
    tabAbout: 'Über mich',
    tabFriends: 'Freunde',
    tabEvents: 'Teilgenommene Events',
    tabGroups: 'Gruppen',
    tabStories: 'Storys',
    tabInterests: 'Interessen',
    emptyProfileStories: 'Noch keine archivierten Storys.',
    emptyProfileInterests: 'Noch keine Interessen ausgewählt.',
    interestsTitle: 'Interessen',
    badgesTitle: 'Abzeichen',
    badgesEmpty: 'Noch keine Abzeichen.',
    badgeEarned: 'Erhalten: {date}',
    mutualFriends: '{n} gemeinsame Freunde',
    sharedGroups: '{n} gemeinsame Gruppen',
    sharedEventNamed: 'Ihr habt beide an {title} teilgenommen',
    sharedEvents: '{n} gemeinsame Events',
    friendsAttending: '{n} Freunde nehmen teil',
    friendsInGroup: '{n} Freunde in dieser Gruppe',
    emptyProfileEvents: 'Noch keine veröffentlichten Veranstaltungen.',
    emptyProfileGroups: 'Noch keine sichtbare Gruppenmitgliedschaft.',
    attendedLabel: 'Teilgenommen',
    verifiedAttendanceLabel: 'Bestätigte Teilnahme',
  },
  explore: {
    title: 'Entdecken',
    lead: 'Entdecke Menschen, Events und Communities in deiner Stadt.',
    all: 'Alle',
    people: 'Personen',
    events: 'Events',
    groups: 'Gruppen',
    businesses: 'Unternehmen',
    campaigns: 'Kampagnen',
    empty: 'In dieser Kategorie gibt es noch nichts zu entdecken.',
    error: 'Entdecken konnte nicht geladen werden.',
    nearbyPeople: 'Personen in der Nähe',
    upcomingEvents: 'Events für dich',
    nearbyGroups: 'Gruppen, die dich interessieren könnten',
    nearbyBusinesses: 'Unternehmen in deiner Stadt',
    nearbyCampaigns: 'Aktive Kampagnen',
    addFriend: 'Freund hinzufügen',
    viewAll: 'Alle ansehen',
    emptyPeople: 'In der Nähe gibt es noch keine Personen zum Vorschlagen.',
    emptyEvents: 'Gerade keine Events zum Vorschlagen.',
    emptyGroups: 'Noch keine Gruppen zum Vorschlagen.',
    emptyBusinesses: 'In deiner Stadt gibt es noch keine Unternehmen zum Entdecken.',
    emptyCampaigns: 'Gerade keine aktiven Kampagnen.',
    sameDistrict: 'Gleicher Bezirk',
    sameCity: 'Gleiche Stadt',
    viewProfile: 'Profil ansehen',
    viewEvent: 'Details ansehen',
    joinEvent: 'Teilnehmen',
    joinedEvent: 'Du nimmst teil',
    joinWaitlist: 'Zur Warteliste',
    activeCampaign: 'Aktive Kampagne',
  },
  saved: {
    title: 'Gespeichert',
    lead: 'Beiträge, Events, Gruppen, Unternehmen und Kampagnen, die Sie gespeichert haben.',
    all: 'Alle',
    posts: 'Beiträge',
    events: 'Events',
    groups: 'Gruppen',
    businesses: 'Unternehmen',
    campaigns: 'Kampagnen',
    empty: 'Sie haben noch nichts gespeichert.',
    error: 'Gespeicherte Inhalte konnten nicht geladen werden.',
    save: 'Speichern',
    saved: 'Gespeichert',
    unsave: 'Entfernen',
  },
  calendar: {
    title: 'Mein Kalender',
    lead: 'Ihre teilgenommenen Events als Agenda und Monatsansicht.',
    viewCalendar: 'Kalender',
    viewList: 'Liste',
    today: 'Heute',
    week: 'Diese Woche',
    upcoming: 'Bevorstehend',
    past: 'Vergangen',
    empty: 'In diesem Zeitraum gibt es keine teilgenommenen Events.',
    error: 'Kalender konnte nicht geladen werden.',
    open: 'Zum Kalender',
    going: 'Nimmt teil ✓',
    here: 'Ich bin da 👋',
    attended: 'Du warst dabei',
    verified: 'Bestätigt ✓',
  },
  groups: {
    title: 'Gruppen',
    lead: 'Entdecken Sie öffentliche lokale Gruppen an Ihrem Standort.',
    create: 'Gruppe erstellen',
    createTitle: 'Gruppe erstellen',
    mine: 'Meine Gruppen',
    manage: 'Verwalten',
    name: 'Gruppenname',
    description: 'Beschreibung',
    category: 'Kategorie',
    allCategories: 'Alle Kategorien',
    scope: 'Umfang',
    scopeDistrict: 'Bezirk',
    scopeProvince: 'Provinz',
    save: 'Speichern',
    saving: 'Wird gespeichert',
    createdDraft:
      'Die Gruppe wurde als Entwurf erstellt. Sie kann zur Freigabe eingereicht werden.',
    empty: 'Für Ihren Standort sind keine aktiven Gruppen verfügbar.',
    emptyMine: 'Du bist noch keiner Gruppe beigetreten.',
    join: 'Beitreten',
    leave: 'Verlassen',
    openChat: 'Chat öffnen',
    submit: 'Zur Freigabe senden',
    members: 'Mitglieder',
    posts: 'Beiträge',
    emptyPosts: 'In dieser Gruppe gibt es noch keine Beiträge.',
    postPlaceholder: 'In der Gruppe teilen',
    post: 'Posten',
    likes: 'Likes',
    comments: 'Kommentare',
    makeModerator: 'Zum Moderator machen',
    remove: 'Entfernen',
    error: 'Gruppenaktion konnte nicht abgeschlossen werden.',
    loadError: 'Deine Gruppen konnten nicht geladen werden.',
    detail: 'Gruppe ansehen',
    about: 'Über die Gruppe',
    membersTitle: 'Mitglieder',
    memberSince: 'Beigetreten',
    roleLabels: {
      owner: 'Eigentümer',
      admin: 'Admin',
      moderator: 'Moderator',
      member: 'Mitglied',
    },
    pendingNote: 'Diese Gruppe wartet auf die Freigabe und wird danach öffentlich sichtbar.',
    draftNote: 'Diese Gruppe ist noch ein Entwurf. Nur du siehst sie, bis du sie einreichst.',
    rejectedNote: 'Dieser Gruppenantrag wurde abgelehnt.',
    changesNote:
      'Die Verwaltung hat Änderungen angefordert. Bitte aktualisieren und erneut senden.',
    joinNote: 'Tritt der Gruppe bei, um im Gruppen-Feed zu posten.',
    spokespersons: 'Gruppensprecher',
    spokespersonRole: 'Gruppensprecher',
    categoryLabels: {
      'local-life': 'Lokales Leben',
      sports: 'Sport',
      culture: 'Kultur',
      parents: 'Eltern',
      'help-and-solidarity': 'Hilfe und Solidarität',
      hobbies: 'Hobbys',
    },
    emptyCategories: 'Es sind noch keine Gruppenkategorien verfügbar.',
    categoriesLoading: 'Kategorien werden geladen…',
    tabPosts: 'Beiträge',
    tabAbout: 'Info',
    tabMembers: 'Mitglieder',
    tabEvents: 'Events',
    tabChat: 'Chat',
    manageGeneral: 'Allgemein',
    manageAppearance: 'Erscheinungsbild',
    manageMembers: 'Mitglieder',
    manageRoles: 'Rollen / Admins',
    manageContents: 'Inhalte',
    manageComments: 'Kommentare',
    manageModeration: 'Moderation',
    manageChannels: 'Kanäle / Chat',
    manageEvents: 'Events',
    manageSettings: 'Einstellungen',
    avatarLabel: 'Gruppenfoto',
    coverLabel: 'Titelbild',
    uploadImage: 'Hochladen',
    changeImage: 'Ersetzen',
    removeImage: 'Entfernen',
    banned: 'Gesperrt',
    ban: 'Sperren',
    unban: 'Sperre aufheben',
    banReason: 'Grund',
    banUntil: 'Endet am',
    permanent: 'Dauerhaft',
    temporary: 'Befristet',
    bannedBy: 'Gesperrt von',
    bannedAt: 'Gesperrt am',
    bannedNote: 'Sie sind in dieser Gruppe gesperrt.',
    filterAll: 'Alle',
    filterAdmins: 'Admins',
    filterModerators: 'Moderatoren',
    filterMembers: 'Mitglieder',
    filterBanned: 'Gesperrte',
    searchMembers: 'Mitglieder suchen',
    makeAdmin: 'Zum Admin machen',
    makeMember: 'Zum Mitglied machen',
    hideContent: 'Entfernen',
    moderationReason: 'Moderationsgrund',
    reported: 'Meldungen',
    recentActions: 'Letzte Aktionen',
    archiveChannel: 'Kanal deaktivieren',
    restoreChannel: 'Kanal aktivieren',
    createEvent: 'Event erstellen',
    emptyBans: 'Keine gesperrten Mitglieder.',
    emptyComments: 'Keine Kommentare zur Prüfung.',
    emptyEvents: 'Diese Gruppe hat noch keine Events.',
    emptyModeration: 'Keine offenen Moderationspunkte.',
  },
  security: {
    title: 'Sicherheit',
    lead: 'Hier können Sie Ihr Kontopasswort ändern.',
    cardTitle: 'Passwortsicherheit',
    cardBody: 'Ein starkes, einzigartiges Passwort schützt Ihr Konto und lokales Profil.',
    currentPasswordLabel: 'Aktuelles Passwort',
    newPasswordLabel: 'Neues Passwort',
    submit: 'Passwort ändern',
    success: 'Ihr Passwort wurde aktualisiert.',
    errorCurrentInvalid: 'Aktuelles Passwort ist falsch.',
    errorReuse: 'Neues Passwort muss sich vom aktuellen unterscheiden.',
  },
  onboarding: {
    locationTitle: 'Standort wählen',
    locationLead: 'Wo befinden Sie sich?',
    welcomeTitle: 'Willkommen bei SosyoSpark',
    privacyNote:
      'Der Standort bestimmt lokale Inhalte und Veranstaltungen. Änderungen erfordern 30 Tage Wartezeit und eine Freigabe durch die Verwaltung.',
    localFeedTitle: 'Lokaler Feed',
    localFeedBody: 'Provinz und Bezirk heben Gespräche in Ihrer Nähe hervor.',
    nearbyTitle: 'Angebote in der Nähe',
    nearbyBody: 'Events, Gruppen und Unternehmen werden relevanter angezeigt.',
    locationBody: 'Wählen Sie Provinz und Bezirk, um Ihren lokalen Feed zu starten.',
    provinceLabel: 'Provinz',
    districtLabel: 'Bezirk',
    districtPlaceholder: 'Zuerst Provinz wählen',
    submit: 'Standort speichern',
    saving: 'Wird gespeichert',
    saveError: 'Standort konnte nicht gespeichert werden. Bitte erneut versuchen.',
    waitError: 'Sie müssen warten, bevor Sie Ihren Standort erneut ändern.',
  },
  locationSettings: {
    title: 'Standort',
    waitWarning:
      'Für Standortänderungen gilt eine Wartezeit von 30 Tagen. Verbleibende Tage: {days}.',
    lead: 'Hier sehen Sie Provinz und Bezirk für Ihren lokalen Feed.',
    currentTitle: 'Aktueller Standort',
    empty: 'Noch kein Standort ausgewählt.',
    policyNote:
      'Standortänderungen werden aus Sicherheitsgründen erst nach Freigabe durch die Verwaltung angewendet.',
    pendingTitle: 'Ihre Standortänderung wird geprüft.',
    pendingLead: 'Bis zur Entscheidung bleibt Ihr aktueller Standort aktiv.',
    currentLabel: 'Aktuell',
    requestedLabel: 'Beantragt',
    statusLabel: 'Status',
    pendingStatus: 'In Prüfung',
    requestDateLabel: 'Beantragt am',
    changeTitle: 'Neuen Standort beantragen',
    newProvinceLabel: 'Neue Provinz',
    newDistrictLabel: 'Neuer Bezirk',
    submit: 'Standortänderung beantragen',
    saving: 'Wird gesendet',
    success: 'Ihr Antrag auf Standortänderung wurde gesendet.',
    cancel: 'Antrag stornieren',
    cancelling: 'Wird storniert',
    cancelled: 'Ihr Antrag auf Standortänderung wurde storniert.',
    loadError: 'Der Antrag auf Standortänderung konnte nicht geladen werden.',
    pendingError: 'Ein Antrag auf Standortänderung wird bereits geprüft.',
    sameLocationError: 'Der neue Standort muss sich vom aktuellen unterscheiden.',
    cancelError: 'Der Antrag auf Standortänderung konnte nicht storniert werden.',
    relationError: 'Der ausgewählte Bezirk gehört nicht zu dieser Provinz.',
  },
  premiumRail: {
    body: 'Erstelle mehr Gruppen und füge Beiträgen mehr Bilder hinzu.',
    cta: 'Premium ansehen',
    badge: 'Premium',
  },
  states: {
    draft: 'Entwurf',
    pending_approval: 'Wartet auf Freigabe',
    pending: 'Ausstehend',
    active: 'Aktiv',
    published: 'Veröffentlicht',
    approved: 'Freigegeben',
    accepted: 'Angenommen',
    rejected: 'Abgelehnt',
    changes_requested: 'Änderungen erforderlich',
    suspended: 'Ausgesetzt',
    banned: 'Gesperrt',
    archived: 'Archiviert',
    closed: 'Geschlossen',
    cancelled: 'Storniert',
    completed: 'Abgeschlossen',
    expired: 'Abgelaufen',
    open: 'Offen',
    winner_selected: 'Gewinner gewählt',
    payment_pending: 'Zahlung ausstehend',
    awarded: 'Vergeben',
    payment_defaulted: 'Zahlung ausgefallen',
    failed: 'Gescheitert',
    confirmed: 'Bestätigt',
    waitlisted: 'Auf Warteliste',
    checked_in: 'Bestätigt',
    cancelled_by_organizer: 'Vom Veranstalter storniert',
    cancelled_by_admin: 'Von der Verwaltung storniert',
    cancelled_by_participant: 'Von Teilnehmenden abgesagt',
    submitted: 'Eingereicht',
    withdrawn: 'Zurückgezogen',
    disqualified: 'Disqualifiziert',
    selected: 'Ausgewählt',
    not_selected: 'Nicht ausgewählt',
    superseded: 'Ersetzt',
    revoked: 'Widerrufen',
    removed: 'Entfernt',
    left: 'Verlassen',
    deleted: 'Gelöscht',
    hidden: 'Ausgeblendet',
    paused: 'Pausiert',
    issued: 'Nicht verwendet',
    redeemed: 'Eingelöst',
    unused: 'Nicht verwendet',
    running: 'Läuft',
    scheduled: 'Geplant',
    finished: 'Beendet',
    reviewing: 'In Prüfung',
    resolved: 'Bearbeitet',
    dismissed: 'Abgewiesen',
    spam: 'Spam',
    harassment: 'Belästigung',
    hate_speech: 'Hassrede',
    violence: 'Gewalt',
    sexual_content: 'Sexuelle Inhalte',
    fraud: 'Betrug',
    privacy: 'Privatsphäre',
    illegal: 'Illegale Inhalte',
    other: 'Sonstiges',
    no_violation: 'Kein Verstoß',
    action_taken: 'Maßnahme ergriffen',
    duplicate: 'Doppelte Meldung',
    insufficient_context: 'Zu wenig Kontext',
    warning: 'Verwarnung',
    temporary_restriction: 'Vorübergehende Einschränkung',
    suspension: 'Sperrung',
    permanent_closure: 'Dauerhafte Schließung',
    posting: 'Beiträge',
    commenting: 'Kommentare',
    group_creation: 'Gruppen anlegen',
    event_creation: 'Veranstaltungen anlegen',
    organization_actions: 'Organisationsaktionen',
    messaging: 'Nachrichten',
    user: 'Nutzer',
    post: 'Beitrag',
    comment: 'Kommentar',
    group: 'Gruppe',
    event: 'Veranstaltung',
    organization_profile: 'Organisationsprofil',
    ad_campaign: 'Anzeigenkampagne',
    story: 'Story',
    showcase_item: 'Schaufenstereintrag',
    dm_message: 'Direktnachricht',
    group_chat_message: 'Gruppenchat-Nachricht',
    review: 'Bewertung',
    showcase: 'Schaufenster',
    disabled: 'Deaktiviert',
    succeeded: 'Erfolgreich',
    posted: 'Verbucht',
    reversed: 'Storniert',
    created: 'Erstellt',
    provisional: 'Vorläufig',
    replaced: 'Ersetzt',
    not_required: 'Nicht erforderlich',
    authorized: 'Autorisiert',
    paid: 'Bezahlt',
    refund_pending: 'Erstattung ausstehend',
    refunded: 'Erstattet',
    province: 'Provinz',
    district: 'Bezirk',
    instant: 'Sofort',
    business: 'Unternehmen',
    institution: 'Institution',
    municipality: 'Gemeinde',
    university: 'Universität',
    no_venue: 'Ohne Ort',
    direct_venue: 'Direkter Ort',
    hosting_offers: 'Gastgeber-Angebote',
    sealed_hosting_bid: 'Verdecktes Gebot',
    platform_admin: 'Plattform-Administration',
  },
  notificationCenter: {
    title: 'Benachrichtigungen',
    lead: 'Freundschafts-, Beitrags- und Kontoaktivitäten.',
    types: {
      system_message: 'SosyoSpark-Systemnachricht',
      friend_request_received: 'hat dir eine Freundschaftsanfrage gesendet',
      friend_request_accepted: 'hat deine Freundschaftsanfrage angenommen',
      post_liked: 'gefällt dein Beitrag',
      post_commented: 'hat deinen Beitrag kommentiert',
      post_mentioned: 'hat dich in einem Beitrag erwähnt',
      comment_mentioned: 'hat dich in einem Kommentar erwähnt',
      group_membership: 'Deine Gruppenmitgliedschaft wurde geändert',
      event_update: 'Eine Veranstaltung wurde aktualisiert',
      event_reminder: 'Ein Event, an dem Sie teilnehmen, steht bevor',
      organization_approval: 'Dein Organisationsantrag wurde aktualisiert',
      ad_approval: 'Deine Anzeigenkampagne wurde aktualisiert',
      auction_result: 'Ein Ausschreibungsergebnis wurde veröffentlicht',
      eft_update: 'Deine Banküberweisungsanfrage wurde aktualisiert',
      premium_update: 'Deine Premium-Mitgliedschaft wurde aktualisiert',
      moderation_update: 'Dein Moderationsstatus wurde aktualisiert',
    },
  },
  shell: {
    myOrganizations: 'Unternehmensverwaltung',
    adminConsole: 'Verwaltung',
    manageSection: 'Verwaltung',
    discoverSection: 'Entdecken',
    accountSection: 'Konto',
    composeCta: 'Beitrag erstellen',
    notificationsTitle: 'Benachrichtigungen',
    notificationsEmpty: 'Keine neuen Benachrichtigungen.',
    markAllRead: 'Alle als gelesen markieren',
    markRead: 'Als gelesen markieren',
    unread: 'Ungelesen',
    viewAll: 'Alle ansehen',
    storiesTitle: 'Storys',
    addStory: 'Story hinzufügen',
    peopleYouMayKnow: 'Personen, die du kennen könntest',
    peopleEmpty: 'Derzeit keine Vorschläge.',
    upcomingEventsEmpty: 'Keine anstehenden Veranstaltungen.',
    activeEventsEmpty: 'Keine laufenden Veranstaltungen.',
    suggestedGroupsEmpty: 'Keine Gruppenvorschläge.',
    adSlot1: 'Anzeigenplatz 1',
    adSlot2: 'Anzeigenplatz 2',
    adSlotEmpty: 'Derzeit keine aktive Anzeige',
    memberCount: 'Mitglieder',
    retry: 'Erneut versuchen',
    loading: 'Wird geladen',
    errorTitle: 'Inhalt konnte nicht geladen werden',
    errorBody: 'Das kann vorübergehend sein. Bitte später erneut versuchen.',
    forbiddenTitle: 'Kein Zugriff',
    forbiddenBody: 'Dieser Bereich liegt außerhalb Ihrer Berechtigungen.',
    notFoundTitle: 'Inhalt nicht gefunden',
    notFoundBody: 'Er wurde möglicherweise entfernt oder die Adresse hat sich geändert.',
    cancel: 'Abbrechen',
    close: 'Schließen',
    save: 'Speichern',
    saving: 'Wird gespeichert',
    delete: 'Löschen',
    remove: 'Entfernen',
    confirm: 'Bestätigen',
    edit: 'Bearbeiten',
    back: 'Zurück',
    more: 'Weitere Aktionen',
    sponsored: 'Gesponsert',
    premiumBadge: 'Premium-Mitglied',
    deletePostTitle: 'Diesen Beitrag löschen?',
    deletePostBody:
      'Der Beitrag wird aus dem Feed entfernt. Das kann nicht rückgängig gemacht werden.',
    sharePost: 'Teilen',
    reasonLabel: 'Begründung',
    optionalReason: 'Optionale Notiz',
    searchPeople: 'Personen suchen',
    seeProfile: 'Profil ansehen',
    statusDraft: 'Entwurf',
    statusPending: 'Warten auf Freigabe',
    statusApproved: 'Freigegeben',
    statusRejected: 'Abgelehnt',
    statusActive: 'Aktiv',
    statusSuspended: 'Ausgesetzt',
    statusCancelled: 'Storniert',
    statusCompleted: 'Abgeschlossen',
    statusExpired: 'Abgelaufen',
    statusWaitlist: 'Warteliste',
    statusPaymentPending: 'Zahlung ausstehend',
    statusScheduled: 'Geplant',
  },
  showcase: {
    title: 'Persönliches Schaufenster',
    myShowcase: 'Mein Schaufenster',
    manageShowcase: 'Mein Schaufenster verwalten',
    tabShowcase: 'Schaufenster',
    emptyTitle: 'Schaufenster ist leer',
    emptyDescription: 'Präsentiere deine gebrauchten oder handgemachten Artikel.',
    emptyProfileShowcase: 'Dieser Benutzer hat noch keine Artikel im Schaufenster.',
    publicProfileOwnerNote:
      'Über den Verwaltungsbereich können Sie Ihre Schaufensterartikel bearbeiten oder neue hinzufügen.',
    createTitle: 'Artikel hinzufügen',
    editTitle: 'Artikel bearbeiten',
    formTitleLabel: 'Titel',
    formTitlePlaceholder: 'z.B. Handgefertigter Couchtisch',
    formDescriptionLabel: 'Beschreibung',
    formDescriptionPlaceholder: 'Details zum Zustand oder zur Herstellung…',
    formPriceLabel: 'Preis (TRY)',
    formPricePlaceholder: 'z.B. 450',
    formItemTypeLabel: 'Artikeltyp',
    itemTypeSecondHand: 'Gebraucht',
    itemTypeHandmade: 'Handarbeit',
    formDeliveryMethodLabel: 'Lieferart',
    deliveryHandDelivery: 'Selbstabholung',
    deliveryShipping: 'Versand',
    formLocationNoteLabel: 'Standort- / Lieferhinweis (Optional)',
    formLocationNotePlaceholder: 'z.B. Abholung in Muratpaşa möglich',
    imagesLabel: 'Fotos (bis zu 5)',
    imagesHint: 'Das erste Foto wird als Titelbild verwendet.',
    uploadImage: 'Foto hochladen',
    deleteImage: 'Foto löschen',
    quotaUsed: '{used} / {max} aktive Artikel',
    quotaFull: 'Du hast das Limit für aktive Artikel (10) erreicht.',
    statusDraft: 'Entwurf',
    statusActive: 'Zu verkaufen',
    statusReserved: 'Reserviert',
    statusSold: 'Verkauft',
    statusArchived: 'Archiviert',
    publishAction: 'Veröffentlichen',
    reserveAction: 'Reservieren',
    soldAction: 'Als verkauft markieren',
    archiveAction: 'Archivieren',
    editAction: 'Bearbeiten',
    deleteAction: 'Löschen',
    contactSeller: 'Verkäufer kontaktieren',
    sellerTitle: 'Schaufenster-Inhaber',
    productDetails: 'Produktdetails',
    messagesTitle: 'Schaufenster-Nachrichten',
    conversationsTitle: 'Schaufenster-Chats',
    emptyConversations: 'Noch keine Schaufenster-Nachrichten.',
    messagePlaceholder: 'Nachricht schreiben…',
    sendMessage: 'Senden',
    conversationClosedBanner:
      'Dieser Artikel ist verkauft oder archiviert; es können keine Nachrichten gesendet werden.',
    conversationReservedBanner:
      'Dieser Artikel ist reserviert. Nur bestehende Chats können fortgeführt werden.',
    premiumRequiredTitle: 'Premium-Mitgliedschaft erforderlich',
    premiumRequiredDescription:
      'Du benötigst eine Premium-Mitgliedschaft, um ein Schaufenster zu erstellen.',
    premiumGraceBanner:
      'Deine Premium-Mitgliedschaft ist abgelaufen. Artikel bleiben 7 Tage sichtbar.',
    prohibitedContentError: 'Dieser Inhalt entspricht nicht den Schaufenster-Richtlinien.',
    imageLimitError: 'Maximal 5 Fotos erlaubt.',
    priceRequired: 'Bitte gib einen gültigen Preis ein.',
    titleRequired: 'Bitte gib einen Titel ein.',
    descriptionRequired: 'Bitte gib eine Beschreibung ein.',
    loadError: 'Schaufenster konnte nicht geladen werden.',
    submitError: 'Aktion konnte nicht abgeschlossen werden.',
  },
};

const catalogs: Record<Locale, Messages> = { tr, en, de };

export function getMessages(locale: Locale): Messages {
  return catalogs[locale];
}
