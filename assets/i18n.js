/* Shared, lightweight i18n for the partner-facing pages (public site + partner dashboard).
   The admin panel is intentionally left out of scope (internal use only).

   Usage:
   - Static HTML: add data-i18n="key" (sets textContent), data-i18n-html="key" (sets innerHTML,
     only for strings that are known-safe, e.g. contain a fixed <a> link), data-i18n-placeholder="key"
     (input placeholder) or data-i18n-title="key" (title attribute). Call I18N.apply() once the DOM
     is ready, and again after injecting new static chrome.
   - JS-generated strings: I18N.t("key") returns the translated string (falls back to English, then
     to the key itself if truly missing).
   - Language choice: I18N.getLang() / I18N.setLang(code). Before login this is stored in
     localStorage only. The partner dashboard additionally persists it to the partner's account
     (see assets/partner-dashboard.js) so it follows the partner across devices.
*/
(function (global) {
  var STORAGE_KEY = "pp_lang";
  // "ru" stays translated in DICT below (so nothing breaks if it's ever
  // re-enabled) but is deliberately left out of LANGS: that's what drives the
  // language switcher's options and auto-detection eligibility, so leaving it
  // out removes it from the selectable list and stops the site from
  // auto-selecting it for Russian-language browsers (they fall back to
  // English instead, same as any other unsupported browser language).
  var LANGS = ["en", "es", "el", "fr", "pt"];
  var LANG_NAMES = { en: "English", ru: "Русский", es: "Español", el: "Ελληνικά", fr: "Français", pt: "Português" };

  var DICT = {
    en: {
      nav_orders: "Your Orders", nav_company: "Company", nav_fleet: "Fleet", nav_finance: "Finance", nav_ridepool: "Ride Pool", nav_account: "Account", nav_today: "Today",
      nav_incomplete: "Incomplete",
      nav_pricelist: "Price list", pl_title: "Price list", pl_sub: "Upload your current prices so we can match you with the right orders. You can replace the file at any time.", pl_banner_title: "Please upload your price list", pl_banner_body: "We need it to offer you the right orders. It takes a minute.", pl_banner_btn: "Upload price list", pl_drop_title: "Click to upload your price list", pl_drop_hint: "PDF, Excel, Word, JPG or PNG · up to 20 MB", pl_on_file: "On file", pl_uploaded_on: "Uploaded", pl_replace: "Replace file", pl_replace_hint: "You can replace the file at any time.", pl_uploading: "Uploading…", pl_saved: "Price list saved.", pl_err_type: "This file type is not supported. Use PDF, Excel, Word, JPG or PNG.", pl_err_size: "The file is larger than 20 MB.", pl_err_generic: "Could not upload the file. Please try again.",
      search_placeholder: "Search by order #, route or partner…",
      today_sub: "Your trips for today, sorted by pickup time.", today_empty: "No trips scheduled for today.",
      pay_details_alert_title: "Payment details are missing", pay_details_alert_body: "Add your bank details below — required before you can generate your invoice.",
      logout: "Log out",

      home_eyebrow: "Partner portal", home_title: "Fleet Partner Portal",
      home_lede: "Register your company, upload your documents, and receive orders assigned directly to you.",
      home_new_title: "New partner", home_new_sub: "Create your account, add your vehicles and drivers, and upload the required documents.",
      home_new_btn: "Create partner account",
      home_existing_title: "Already registered", home_existing_sub: "Sign in to see your orders and manage your documents.",
      home_existing_btn: "Sign in",
      home_how_title: "How it works", home_how_sub: "Everything a partner needs to get active and start receiving orders.",
      home_f1_title: "Direct order assignment", home_f1_body: "Orders go straight into your dashboard. Accept or decline before someone else is asked — no bidding, no marketplace in between.",
      home_f2_title: "Multi-country coverage", home_f2_body: "Register once, then list every city and airport your vehicles actually cover.",
      home_f3_title: "Clear document tracking", home_f3_body: "Upload vehicle and driver documents once and track review status for every slot, right in your account.",

      login_eyebrow: "Partner portal", login_title: "Sign in",
      login_lede_pre: "Not registered yet? ", login_lede_link: "Create a partner account", login_lede_post: ".",
      login_email: "Email", login_password: "Password", login_btn: "Sign in",

      register_eyebrow: "Partner registration", register_title: "Create your partner account",
      register_lede_pre: "Register your company account below. You'll add your vehicles, drivers and documents from your dashboard right after you sign in. Already registered? ",
      register_lede_link: "Sign in", register_lede_post: ".",
      register_section_account_title: "Company & account", register_section_account_sub: "Used to sign in to your partner dashboard right after you register.",
      register_company_name: "Company name", register_email: "Email", register_phone: "Contact phone number", register_password: "Password",
      register_country: "Country", register_city: "City of service",
      register_airports_label: "Airports you cover", register_airports_sub: "Select a country and city above, then search and add every airport your company serves there.",
      register_vehicle1_title: "Vehicle 1", register_vehicle2_title: "Vehicle 2", register_vehicle2_sub: "Only if this company has a second vehicle — otherwise leave blank.",
      register_plate: "Plate number",
      register_driver1_title: "Driver 1", register_driver2_title: "Driver 2", register_driver2_sub: "Only if this company has a second driver — otherwise leave blank.",
      register_driver_name: "Driver name",
      register_other_title: "Other document", register_other_sub: "Optional — anything that doesn't fit above.", register_other_desc: "What is this document?",
      register_hero_eyebrow: "Partner network", register_hero_headline: "Your fleet, connected.",
      register_hero_prop1: "Orders go straight into your dashboard — accept or decline, no bidding.",
      register_hero_prop2: "Register once, then list every city and airport your vehicles cover.",
      register_hero_prop3: "Upload documents once, track review status for every slot.",
      register_submit_btn: "Create account",
      register_next_note: "Next: sign in and add your vehicles, drivers and documents from the dashboard.",
      register_success_title: "Application submitted", register_goto_login: "Go to sign in",

      dash_orders_title: "Orders", dash_orders_sub: "Orders assigned to you by the admin. Accept or decline before someone else is asked.",
      dash_company_title: "Company", dash_company_sub: "Your company profile and the documents we have on file.",
      dash_fleet_title: "Fleet", dash_fleet_sub: "Manage your vehicles and drivers. Click a card to edit details and documents.",
      dash_finance_title: "Finance", dash_finance_sub: "Your completed trips and earnings. Every completed order (including confirmed no-shows) counts here automatically.",
      fin_export_csv: "Export CSV", fin_print: "Print", fin_th_route: "Route", fin_th_price: "Price",

      dash_ridepool_title: "Ride Pool", dash_ridepool_sub: "A live feed of nearby ride requests in your coverage area.",
      ridepool_locked_title: "Pool access is locked during your trial",
      ridepool_locked_body: "The open ride pool unlocks once your 30-day trial period ends. Until then, you'll only receive orders assigned to you directly.",
      ridepool_available_label: "available now",
      trial_title: "Trial period", trial_sub: "Starts automatically with your first completed order and runs for 30 days.",
      fin_stat_noshows: "No-shows (confirmed)",
      dash_account_title: "Account", dash_account_sub: "Your company's details on file",

      stat_new: "New", stat_accepted: "Accepted", stat_completed: "Completed", stat_closed: "Declined / cancelled",

      th_order: "Order #", th_start: "Start point", th_dest: "Destination", th_date: "Date", th_time: "Time",
      th_vehicle: "Vehicle", th_passengers: "Passengers", th_price: "Price", th_action: "Action",

      empty_new: "No new orders right now.", empty_accepted: "Nothing in progress right now.", empty_completed: "No completed orders yet.",

      od_trip: "Trip", od_passenger_price: "Passenger & price", od_vehicle_driver: "Vehicle & driver", od_trip_progress: "Trip progress", od_route_link: "Route: pickup → dropoff",
      fl_date: "Date", fl_pickup_time: "Pickup time", fl_buffer_time: "Waiting time", fl_vehicle_type: "Vehicle type", fl_vehicles_needed: "Vehicles needed", fl_meet_greet: "Meet & greet sign",
      tt_title: "Trip timing", tt_note: "Please follow the timing below", tt_flight: "Flight arrival", tt_buffer: "Buffer time", tt_pickup: "Pickup time", tt_waiting: "Waiting time", tt_min: "min",
      late_cancel_badge: "Late cancellation", late_cancel_note: "Cancelled less than 12 hours before pickup. This order is counted as completed and is included in your invoice.",
      "sp_badge": "Special ride", "sp_choose_btn": "Choose driver & vehicle", "sp_banner_title": "Special ride", "sp_banner_pick": "Choose a vehicle and a driver from your fleet. You can accept this order only after you have chosen both.", "sp_banner_done": "You can change the vehicle and the driver for this ride, but they cannot be removed.", "sp_request_label": "Special request", "sp_pick_title": "Vehicle & driver for this ride", "sp_vehicle_lbl": "Vehicle", "sp_driver_lbl": "Driver", "sp_required": "Required", "sp_hint_need": "Choose a vehicle and a driver to accept this order.", "sp_no_fleet": "You have no vehicles or drivers in your Fleet yet. Add them first, then come back to accept this order.", "sp_go_fleet": "Open Fleet", "sp_keep": "A special ride must keep a vehicle and a driver.", "sp_err_accept": "Could not accept the order. Choose a vehicle and a driver and try again.", "ag_modal_title": "Working agreement", "ag_modal_intro": "Please read the agreement below. Scroll to the end to enable the Confirm button.", "ag_progress": "Scroll to the end to confirm", "ag_progress_done": "You have reached the end", "ag_btn_later": "Remind me later", "ag_btn_confirm": "Confirm", "ag_btn_close": "Close", "ag_banner": "Your working agreement is waiting for your confirmation.", "ag_btn_read": "Read & confirm", "ag_accepted": "Working agreement accepted", "ag_accepted_on": "Accepted on", "ag_read_again": "Read the agreement", "ag_err": "Could not save your confirmation. Please try again.",
      pc_hidden: "Hidden", pc_hidden_note: "Passenger contacts are hidden for completed trips.",
      tt_cap_flight: "landing time", tt_cap_buffer: "after landing", tt_cap_pickup: "arrival + buffer", tt_cap_wait: "at pickup", tt_help_aria: "What is buffer time?", tt_help_text: "Buffer time is the time between the flight landing and the pickup. It covers passport control and baggage. If the flight is delayed, the pickup time moves automatically and the driver sees the new time.",
      rq_btn: "Need a change?", rq_title: "Need a change?", rq_info: "During your trial an order can't be declined. If the price doesn't work or something needs clarifying, press “Need a change?” and the order goes back to us.", rq_intro: "Tell us the price you can accept or what needs to be clarified. The order goes back to us and we'll get back to you.", rq_what: "What should change?", rq_w_price: "Price", rq_comment: "Details", rq_comment_ph: "What needs to be clarified?", rq_choose: "Select…", rq_send: "Send to dispatcher", rq_cancel: "Cancel", rq_sent: "Request sent — the order has gone back to us. Please also write to us in the WhatsApp chat and explain the reason for the change, so we can update it faster.", rq_err: "Could not send. Try again.", rq_need: "Please fill in all fields.", rq_ok: "OK", rq_w_details: "Clarify details", rq_price: "Price you can accept",
      btn_accept: "Accept", btn_decline: "Decline", btn_save: "Save", btn_more: "More", btn_back_to_orders: "Back to orders",
      btn_driver_link: "Driver link", driver_link_err: "Could not create the link. Try again.", driver_link_manual: "Copy this link and send it to the driver:",
      no_show_pending: "Reported as a customer no-show — pending review.",
      report_no_show_btn: "Report customer no-show",

      stage_on_the_way: "On the way", stage_arrived: "Arrived at pickup", stage_in_car: "Passenger on board", stage_dropped_off: "Dropped off",

      company_details_title: "Company details", company_documents_title: "Company documents",
      company_documents_sub: "Click a box to upload a document. Click it again any time to replace the file.",
      other_documents_title: "Other documents", other_documents_sub: "Anything that doesn't fit the categories above",
      save_changes_btn: "Save changes",

      fleet_vehicles_tab: "Vehicles", fleet_drivers_tab: "Drivers",

      account_id_label: "Account ID", account_email_label: "Email", account_company_label: "Company",
      account_country_label: "Country", account_status_label: "Status", account_since_label: "Member since",
      contact_coverage_title: "Contact & coverage", contact_coverage_sub: "Shown to our team only — keep this up to date so we can reach you and route the right orders your way.",
      contact_phone_label: "Contact phone number", city_of_service_label: "City of service", airports_you_cover_label: "Airports you cover",
      language_label: "Dashboard language",

      pending_banner_title: "Your documents are still under review.",
      pending_banner_body: "You can use your dashboard, but you won't receive orders until an admin activates your account.",
      company_doc_alert_title: "Some company documents are still needed",
      company_doc_alert_body: "Upload them below — this notice clears once an admin approves them.",

      nav_contract: "Contract", nav_referrals: "Referrals",
      dash_contract_title: "Contract", dash_contract_sub: "Your cooperation agreement with us, once it's been signed by both sides.",
      dash_referrals_title: "Referrals", dash_referrals_sub: "Invite other fleets to join us. While their account stays active, you earn 7% of their completed-order value as a bonus.",
      contract_none: "Your contract hasn't been uploaded yet.", contract_uploaded_on: "Uploaded", btn_download: "Download",
      contract_confirm_btn: "Confirm", contract_confirmed_badge: "Confirmed",
      contract_confirm_alert_title: "Please confirm you've reviewed this contract",
      contract_confirm_alert_body: "Clicking Confirm records that you've read and accept it — nothing else on your account is affected either way.",
      ref_link_title: "Your referral link", copy_btn: "Copy", copied_label: "Copied!",
      ref_list_title: "Your referrals", ref_none: "No one yet — share your link above.",
      ref_awaiting_review: "Awaiting document review", ref_trial_day: "Trial · day", ref_active: "Active", ref_earned_label: "earned",
      fin_stat_referral_bonus: "Referral bonus",
      invoice_during_trial: "During trial", invoice_trial_ended: "Trial ended",
      btn_generate_invoice: "Generate Invoice", btn_view_invoice: "View Invoice",
      invoice_note_trial: "Available once your trial period ends.",
      invoice_note_needs_details: "Needs your payment details saved first, under Account.",
      invoice_err_missing_billing: "Billing details aren't set up yet — contact us.",
      invoice_err_missing_payment: "Save your payment details under Account first.",
      invoice_err_generic: "Could not generate the invoice. Try again.",
      invoice_send_err_not_configured: "Email sending isn't set up yet — the invoice wasn't sent. Contact us.",
      invoice_send_err_generic: "Could not send the invoice email. Try again.",
      invoice_modal_title: "Invoice", btn_close: "Close", btn_send_invoice: "Send Invoice",
      invoice_status_label: "Status", invoice_no_label: "No.", invoice_issued_label: "Issued",
      invoice_period_label: "Period", invoice_sent_to_label: "Sent to",
      invoice_party_summary: "Trial period summary", invoice_party_account: "Partner account", invoice_party_payto: "Pay to",
      invoice_th_trip: "Trip", invoice_th_amount: "Amount", invoice_no_trips: "No completed trips in this period.", invoice_total: "Total",
      invoice_foot_processing: "Typically processed within 3–7 business days.",
      invoice_foot_after_trial: "Trips completed after the trial period are not included on this invoice.",
      invoice_status_generated: "Generated", invoice_status_sent: "Sent", invoice_status_received: "Received",
      invoice_status_processing: "Processing", invoice_status_paid: "Paid",
      invoice_status_accepted: "Accepted", btn_download_pdf: "Download PDF", btn_print_invoice: "Print", invoice_pdf_err: "Could not create the PDF. Please try again.",
      invoice_party_supplier: "Supplier (partner)", invoice_party_billto: "Bill to",
      pay_details_title: "Payment details",
      pay_details_sub: "Used to fill in \"pay to\" on your trial invoice — fill these in before generating it, under Finance.",
      pay_holder_label: "Account holder name", pay_bank_label: "Bank name", pay_account_label: "IBAN / account number",
      pay_swift_label: "SWIFT / BIC", pay_currency_label: "Currency", saved_label: "Saved.",
      pager_prev: "← Prev", pager_next: "Next →", pager_label: "Page {page} of {pages}",
    },
    ru: {
      nav_orders: "Мои заказы", nav_company: "Компания", nav_fleet: "Автопарк", nav_finance: "Финансы", nav_ridepool: "Пул поездок", nav_account: "Аккаунт", nav_today: "Сегодня",
      nav_incomplete: "Не завершено",
      nav_pricelist: "Прайс-лист", pl_title: "Прайс-лист", pl_sub: "Загрузите актуальные цены, чтобы мы подбирали вам подходящие заказы. Файл можно заменить в любой момент.", pl_banner_title: "Загрузите ваш прайс-лист", pl_banner_body: "Он нужен, чтобы мы предлагали вам подходящие заказы. Это займёт минуту.", pl_banner_btn: "Загрузить прайс-лист", pl_drop_title: "Нажмите, чтобы загрузить прайс-лист", pl_drop_hint: "PDF, Excel, Word, JPG или PNG · до 20 МБ", pl_on_file: "Загружен", pl_uploaded_on: "Загружено", pl_replace: "Заменить файл", pl_replace_hint: "Файл можно заменить в любой момент.", pl_uploading: "Загрузка…", pl_saved: "Прайс-лист сохранён.", pl_err_type: "Этот тип файла не поддерживается. Используйте PDF, Excel, Word, JPG или PNG.", pl_err_size: "Файл больше 20 МБ.", pl_err_generic: "Не удалось загрузить файл. Попробуйте ещё раз.",
      search_placeholder: "Поиск по номеру заказа, маршруту или партнёру…",
      today_sub: "Ваши поездки на сегодня, по времени подачи.", today_empty: "На сегодня поездок нет.",
      pay_details_alert_title: "Не указаны платёжные реквизиты", pay_details_alert_body: "Укажите банковские реквизиты ниже — это нужно для формирования инвойса.",
      logout: "Выйти",

      home_eyebrow: "Портал партнёров", home_title: "Портал партнёров автопарка",
      home_lede: "Зарегистрируйте компанию, загрузите документы и получайте заказы напрямую.",
      home_new_title: "Новый партнёр", home_new_sub: "Создайте аккаунт, добавьте автомобили и водителей, загрузите необходимые документы.",
      home_new_btn: "Создать аккаунт партнёра",
      home_existing_title: "Уже зарегистрированы", home_existing_sub: "Войдите, чтобы увидеть свои заказы и управлять документами.",
      home_existing_btn: "Войти",
      home_how_title: "Как это работает", home_how_sub: "Всё, что нужно партнёру, чтобы начать получать заказы.",
      home_f1_title: "Прямое назначение заказов", home_f1_body: "Заказы сразу попадают в ваш личный кабинет. Принимайте или отклоняйте до того, как предложат другому — без торгов и посредников.",
      home_f2_title: "Работа в нескольких странах", home_f2_body: "Зарегистрируйтесь один раз и укажите все города и аэропорты, которые реально обслуживают ваши автомобили.",
      home_f3_title: "Понятный учёт документов", home_f3_body: "Загрузите документы на машины и водителей один раз и отслеживайте статус проверки по каждому пункту прямо в аккаунте.",

      login_eyebrow: "Портал партнёров", login_title: "Вход",
      login_lede_pre: "Ещё не зарегистрированы? ", login_lede_link: "Создать аккаунт партнёра", login_lede_post: ".",
      login_email: "Email", login_password: "Пароль", login_btn: "Войти",

      register_eyebrow: "Регистрация партнёра", register_title: "Создайте аккаунт партнёра",
      register_lede_pre: "Зарегистрируйте аккаунт компании. Автомобили, водителей и документы вы добавите в личном кабинете сразу после входа. Уже зарегистрированы? ",
      register_lede_link: "Войти", register_lede_post: ".",
      register_section_account_title: "Компания и аккаунт", register_section_account_sub: "Используется для входа в личный кабинет партнёра сразу после регистрации.",
      register_company_name: "Название компании", register_email: "Email", register_phone: "Контактный телефон", register_password: "Пароль",
      register_country: "Страна", register_city: "Город обслуживания",
      register_airports_label: "Аэропорты, которые вы обслуживаете", register_airports_sub: "Выберите страну и город выше, затем найдите и добавьте все аэропорты, которые обслуживает ваша компания.",
      register_vehicle1_title: "Автомобиль 1", register_vehicle2_title: "Автомобиль 2", register_vehicle2_sub: "Только если у компании есть второй автомобиль — иначе оставьте пустым.",
      register_plate: "Номерной знак",
      register_driver1_title: "Водитель 1", register_driver2_title: "Водитель 2", register_driver2_sub: "Только если у компании есть второй водитель — иначе оставьте пустым.",
      register_driver_name: "Имя водителя",
      register_other_title: "Другой документ", register_other_sub: "Необязательно — всё, что не подошло выше.", register_other_desc: "Что это за документ?",
      register_hero_eyebrow: "Сеть партнёров", register_hero_headline: "Ваш автопарк на связи.",
      register_hero_prop1: "Заказы приходят прямо в личный кабинет — принять или отклонить, без торгов.",
      register_hero_prop2: "Зарегистрируйтесь один раз и укажите все города и аэропорты, которые обслуживают ваши автомобили.",
      register_hero_prop3: "Загрузите документы один раз и следите за статусом проверки каждого.",
      register_submit_btn: "Создать аккаунт",
      register_next_note: "Далее: войдите и добавьте автомобили, водителей и документы в личном кабинете.",
      register_success_title: "Заявка отправлена", register_goto_login: "Перейти ко входу",

      dash_orders_title: "Заказы", dash_orders_sub: "Заказы, назначенные вам админом. Принимайте или отклоняйте до того, как предложат другому.",
      dash_company_title: "Компания", dash_company_sub: "Профиль вашей компании и документы, которые у нас есть.",
      dash_fleet_title: "Автопарк", dash_fleet_sub: "Управляйте автомобилями и водителями. Нажмите на карточку, чтобы изменить данные и документы.",
      dash_finance_title: "Финансы", dash_finance_sub: "Ваши завершённые поездки и заработок. Каждый завершённый заказ (включая подтверждённые no-show) учитывается здесь автоматически.",
      fin_export_csv: "Экспорт CSV", fin_print: "Печать", fin_th_route: "Маршрут", fin_th_price: "Цена",

      dash_ridepool_title: "Пул поездок", dash_ridepool_sub: "Лента заявок на поездки в зоне вашего покрытия.",
      ridepool_locked_title: "Доступ к пулу заблокирован на время триала",
      ridepool_locked_body: "Открытый пул поездок станет доступен после окончания 30-дневного триала. А пока вы получаете только заказы, назначенные вам напрямую.",
      ridepool_available_label: "доступно сейчас",
      trial_title: "Триал-период", trial_sub: "Начинается автоматически с вашего первого завершённого заказа и длится 30 дней.",
      fin_stat_noshows: "Неявки (подтверждённые)",
      dash_account_title: "Аккаунт", dash_account_sub: "Данные вашей компании в системе",

      stat_new: "Новые", stat_accepted: "Принятые", stat_completed: "Завершённые", stat_closed: "Отклонённые / отменённые",

      th_order: "№ заказа", th_start: "Откуда", th_dest: "Куда", th_date: "Дата", th_time: "Время",
      th_vehicle: "Авто", th_passengers: "Пассажиры", th_price: "Цена", th_action: "Действие",

      empty_new: "Пока нет новых заказов.", empty_accepted: "Сейчас ничего не в работе.", empty_completed: "Завершённых заказов пока нет.",

      od_trip: "Поездка", od_passenger_price: "Пассажир и цена", od_vehicle_driver: "Авто и водитель", od_trip_progress: "Статус поездки", od_route_link: "Маршрут: подача → высадка",
      fl_date: "Дата", fl_pickup_time: "Время подачи", fl_buffer_time: "Время ожидания", fl_vehicle_type: "Тип авто", fl_vehicles_needed: "Количество машин", fl_meet_greet: "Табличка для встречи",
      tt_title: "Время поездки", tt_note: "Придерживайтесь указанного времени", tt_flight: "Прилёт рейса", tt_buffer: "Буфер после прилёта", tt_pickup: "Время подачи", tt_waiting: "Время ожидания", tt_min: "мин",
      late_cancel_badge: "Поздняя отмена", late_cancel_note: "Отменён менее чем за 12 часов до подачи. Заказ считается выполненным и входит в ваш счёт.",
      "sp_badge": "Особая поездка", "sp_choose_btn": "Выбрать водителя и машину", "sp_banner_title": "Особая поездка", "sp_banner_pick": "Выберите машину и водителя из вашего автопарка. Принять заказ можно только после выбора обоих.", "sp_banner_done": "Машину и водителя для этой поездки можно заменить, но нельзя убрать.", "sp_request_label": "Особая просьба", "sp_pick_title": "Машина и водитель для этой поездки", "sp_vehicle_lbl": "Машина", "sp_driver_lbl": "Водитель", "sp_required": "Обязательно", "sp_hint_need": "Выберите машину и водителя, чтобы принять заказ.", "sp_no_fleet": "В вашем автопарке пока нет машин или водителей. Сначала добавьте их, затем вернитесь и примите заказ.", "sp_go_fleet": "Открыть автопарк", "sp_keep": "У особой поездки должны остаться машина и водитель.", "sp_err_accept": "Не удалось принять заказ. Выберите машину и водителя и попробуйте снова.", "ag_modal_title": "Рабочее соглашение", "ag_modal_intro": "Прочитайте соглашение ниже. Пролистайте до конца, чтобы кнопка «Подтвердить» стала активной.", "ag_progress": "Пролистайте до конца, чтобы подтвердить", "ag_progress_done": "Вы дошли до конца", "ag_btn_later": "Напомнить позже", "ag_btn_confirm": "Подтвердить", "ag_btn_close": "Закрыть", "ag_banner": "Ваше рабочее соглашение ждёт подтверждения.", "ag_btn_read": "Прочитать и подтвердить", "ag_accepted": "Рабочее соглашение принято", "ag_accepted_on": "Принято", "ag_read_again": "Прочитать соглашение", "ag_err": "Не удалось сохранить подтверждение. Попробуйте снова.",
      pc_hidden: "Скрыто", pc_hidden_note: "Контакты пассажира скрыты для завершённых поездок.",
      tt_cap_flight: "время посадки", tt_cap_buffer: "после посадки", tt_cap_pickup: "прилёт + буфер", tt_cap_wait: "на месте подачи", tt_help_aria: "Что такое буфер?", tt_help_text: "Буфер — это время между посадкой рейса и подачей. Оно нужно на паспортный контроль и багаж. Если рейс задерживается, время подачи сдвигается автоматически, а водитель видит новое время.",
      rq_btn: "Нужно изменение?", rq_title: "Нужно изменение?", rq_info: "На пробном периоде заказ нельзя отклонить. Если вам не подходит цена или нужно что-то уточнить, нажмите «Нужно изменение?», и заказ вернётся к нам.", rq_intro: "Укажите цену, которая вам подойдёт, или что нужно уточнить. Заказ вернётся к нам, и мы свяжемся с вами.", rq_what: "Что изменить?", rq_w_price: "Цена", rq_comment: "Подробности", rq_comment_ph: "Что нужно уточнить?", rq_choose: "Выберите…", rq_send: "Отправить диспетчеру", rq_cancel: "Отмена", rq_sent: "Запрос отправлен — заказ вернулся к нам. Пожалуйста, также напишите нам в чат WhatsApp и укажите причину изменения, чтобы мы быстрее обновили заказ.", rq_err: "Не удалось отправить. Попробуйте ещё раз.", rq_need: "Заполните все поля.", rq_ok: "Понятно", rq_w_details: "Уточнить данные", rq_price: "Цена, которая вам подойдёт",
      btn_accept: "Принять", btn_decline: "Отклонить", btn_save: "Сохранить", btn_more: "Ещё", btn_back_to_orders: "Назад к заказам",
      btn_driver_link: "Ссылка для водителя", driver_link_err: "Не удалось создать ссылку. Попробуйте ещё раз.", driver_link_manual: "Скопируйте эту ссылку и отправьте водителю:",
      no_show_pending: "Заявлено как неявка пассажира — ожидает проверки.",
      report_no_show_btn: "Сообщить о неявке пассажира",

      stage_on_the_way: "В пути", stage_arrived: "Прибыл на подачу", stage_in_car: "Пассажир в машине", stage_dropped_off: "Высадка выполнена",

      company_details_title: "Данные компании", company_documents_title: "Документы компании",
      company_documents_sub: "Нажмите на поле, чтобы загрузить документ. Нажмите ещё раз в любой момент, чтобы заменить файл.",
      other_documents_title: "Другие документы", other_documents_sub: "Всё, что не подошло под категории выше",
      save_changes_btn: "Сохранить изменения",

      fleet_vehicles_tab: "Автомобили", fleet_drivers_tab: "Водители",

      account_id_label: "ID аккаунта", account_email_label: "Email", account_company_label: "Компания",
      account_country_label: "Страна", account_status_label: "Статус", account_since_label: "Дата регистрации",
      contact_coverage_title: "Контакты и зона покрытия", contact_coverage_sub: "Видно только нашей команде — держите это в актуальном состоянии, чтобы мы могли с вами связаться и направлять нужные заказы.",
      contact_phone_label: "Контактный телефон", city_of_service_label: "Город обслуживания", airports_you_cover_label: "Аэропорты, которые вы обслуживаете",
      language_label: "Язык кабинета",

      pending_banner_title: "Ваши документы ещё на проверке.",
      pending_banner_body: "Вы можете пользоваться кабинетом, но заказы не будут приходить, пока админ не активирует ваш аккаунт.",
      company_doc_alert_title: "Не хватает некоторых документов компании",
      company_doc_alert_body: "Загрузите их ниже — уведомление исчезнет, как только админ их подтвердит.",

      nav_contract: "Контракт", nav_referrals: "Рефералы",
      dash_contract_title: "Контракт", dash_contract_sub: "Ваш договор о сотрудничестве с нами после подписания обеими сторонами.",
      dash_referrals_title: "Рефералы", dash_referrals_sub: "Приглашайте другие автопарки присоединиться к нам. Пока их аккаунт активен, вы получаете 7% от суммы их завершённых заказов в качестве бонуса.",
      contract_none: "Ваш контракт пока не загружен.", contract_uploaded_on: "Загружено", btn_download: "Скачать",
      contract_confirm_btn: "Подтвердить", contract_confirmed_badge: "Подтверждено",
      contract_confirm_alert_title: "Пожалуйста, подтвердите, что ознакомились с контрактом",
      contract_confirm_alert_body: "Нажатие «Подтвердить» фиксирует, что вы прочитали и принимаете его — это никак не влияет на остальной аккаунт.",
      ref_link_title: "Ваша реферальная ссылка", copy_btn: "Копировать", copied_label: "Скопировано!",
      ref_list_title: "Ваши рефералы", ref_none: "Пока никого — поделитесь ссылкой выше.",
      ref_awaiting_review: "Ожидает проверки документов", ref_trial_day: "Триал · день", ref_active: "Активен", ref_earned_label: "заработано",
      fin_stat_referral_bonus: "Реферальный бонус",
      invoice_during_trial: "Во время триала", invoice_trial_ended: "Триал завершён",
      btn_generate_invoice: "Сформировать инвойс", btn_view_invoice: "Просмотреть инвойс",
      invoice_note_trial: "Доступно после окончания вашего триал-периода.",
      invoice_note_needs_details: "Сначала сохраните свои платёжные реквизиты в разделе «Аккаунт».",
      invoice_err_missing_billing: "Платёжные реквизиты с нашей стороны ещё не настроены — свяжитесь с нами.",
      invoice_err_missing_payment: "Сначала сохраните свои платёжные реквизиты в разделе «Аккаунт».",
      invoice_err_generic: "Не удалось сформировать инвойс. Попробуйте снова.",
      invoice_send_err_not_configured: "Отправка писем ещё не настроена — инвойс не отправлен. Свяжитесь с нами.",
      invoice_send_err_generic: "Не удалось отправить инвойс по почте. Попробуйте снова.",
      invoice_modal_title: "Инвойс", btn_close: "Закрыть", btn_send_invoice: "Отправить инвойс",
      invoice_status_label: "Статус", invoice_no_label: "№", invoice_issued_label: "Выставлен",
      invoice_period_label: "Период", invoice_sent_to_label: "Отправлено на",
      invoice_party_summary: "Сводка за триал-период", invoice_party_account: "Аккаунт партнёра", invoice_party_payto: "Получатель платежа",
      invoice_th_trip: "Поездка", invoice_th_amount: "Сумма", invoice_no_trips: "Нет завершённых поездок за этот период.", invoice_total: "Итого",
      invoice_foot_processing: "Обычно обрабатывается в течение 3–7 рабочих дней.",
      invoice_foot_after_trial: "Поездки, завершённые после триал-периода, в этот инвойс не включаются.",
      invoice_status_generated: "Сформирован", invoice_status_sent: "Отправлен", invoice_status_received: "Принят",
      invoice_status_processing: "В обработке", invoice_status_paid: "Выплачен",
      invoice_status_accepted: "Принят в работу", btn_download_pdf: "Скачать PDF", btn_print_invoice: "Печать", invoice_pdf_err: "Не удалось создать PDF. Попробуйте снова.",
      invoice_party_supplier: "Поставщик (партнёр)", invoice_party_billto: "Плательщик",
      pay_details_title: "Платёжные реквизиты",
      pay_details_sub: "Используются для поля «получатель платежа» в вашем триал-инвойсе — заполните их перед формированием инвойса в разделе «Финансы».",
      pay_holder_label: "Имя владельца счёта", pay_bank_label: "Название банка", pay_account_label: "IBAN / номер счёта",
      pay_swift_label: "SWIFT / BIC", pay_currency_label: "Валюта", saved_label: "Сохранено.",
      pager_prev: "← Назад", pager_next: "Далее →", pager_label: "Страница {page} из {pages}",
    },
    es: {
      nav_orders: "Mis pedidos", nav_company: "Empresa", nav_fleet: "Flota", nav_finance: "Finanzas", nav_ridepool: "Grupo de viajes", nav_account: "Cuenta", nav_today: "Hoy",
      nav_incomplete: "Incompleto",
      nav_pricelist: "Lista de precios", pl_title: "Lista de precios", pl_sub: "Sube tus precios actuales para que podamos asignarte los pedidos adecuados. Puedes reemplazar el archivo en cualquier momento.", pl_banner_title: "Sube tu lista de precios", pl_banner_body: "La necesitamos para ofrecerte los pedidos adecuados. Solo lleva un minuto.", pl_banner_btn: "Subir lista de precios", pl_drop_title: "Haz clic para subir tu lista de precios", pl_drop_hint: "PDF, Excel, Word, JPG o PNG · hasta 20 MB", pl_on_file: "Archivada", pl_uploaded_on: "Subido", pl_replace: "Reemplazar archivo", pl_replace_hint: "Puedes reemplazar el archivo en cualquier momento.", pl_uploading: "Subiendo…", pl_saved: "Lista de precios guardada.", pl_err_type: "Este tipo de archivo no es compatible. Usa PDF, Excel, Word, JPG o PNG.", pl_err_size: "El archivo supera los 20 MB.", pl_err_generic: "No se pudo subir el archivo. Inténtalo de nuevo.",
      search_placeholder: "Buscar por n.º de pedido, ruta o socio…",
      today_sub: "Tus viajes de hoy, ordenados por hora de recogida.", today_empty: "No hay viajes programados para hoy.",
      pay_details_alert_title: "Faltan los datos de pago", pay_details_alert_body: "Añade tus datos bancarios abajo — necesarios para generar tu factura.",
      logout: "Cerrar sesión",

      home_eyebrow: "Portal de socios", home_title: "Portal de socios de flota",
      home_lede: "Registra tu empresa, sube tus documentos y recibe pedidos asignados directamente a ti.",
      home_new_title: "Nuevo socio", home_new_sub: "Crea tu cuenta, añade tus vehículos y conductores, y sube los documentos requeridos.",
      home_new_btn: "Crear cuenta de socio",
      home_existing_title: "Ya registrado", home_existing_sub: "Inicia sesión para ver tus pedidos y gestionar tus documentos.",
      home_existing_btn: "Iniciar sesión",
      home_how_title: "Cómo funciona", home_how_sub: "Todo lo que un socio necesita para activarse y empezar a recibir pedidos.",
      home_f1_title: "Asignación directa de pedidos", home_f1_body: "Los pedidos llegan directo a tu panel. Acepta o rechaza antes de que se le pregunte a otro — sin subastas ni intermediarios.",
      home_f2_title: "Cobertura en varios países", home_f2_body: "Regístrate una vez y añade cada ciudad y aeropuerto que realmente cubren tus vehículos.",
      home_f3_title: "Seguimiento claro de documentos", home_f3_body: "Sube los documentos de vehículos y conductores una vez y sigue el estado de revisión de cada uno desde tu cuenta.",

      login_eyebrow: "Portal de socios", login_title: "Iniciar sesión",
      login_lede_pre: "¿Aún no te has registrado? ", login_lede_link: "Crea una cuenta de socio", login_lede_post: ".",
      login_email: "Correo electrónico", login_password: "Contraseña", login_btn: "Iniciar sesión",

      register_eyebrow: "Registro de socio", register_title: "Crea tu cuenta de socio",
      register_lede_pre: "Registra la cuenta de tu empresa. Añadirás tus vehículos, conductores y documentos desde tu panel justo después de iniciar sesión. ¿Ya estás registrado? ",
      register_lede_link: "Iniciar sesión", register_lede_post: ".",
      register_section_account_title: "Empresa y cuenta", register_section_account_sub: "Se usa para iniciar sesión en tu panel de socio justo después de registrarte.",
      register_company_name: "Nombre de la empresa", register_email: "Correo electrónico", register_phone: "Teléfono de contacto", register_password: "Contraseña",
      register_country: "País", register_city: "Ciudad de servicio",
      register_airports_label: "Aeropuertos que cubres", register_airports_sub: "Selecciona un país y una ciudad arriba, luego busca y añade cada aeropuerto que cubre tu empresa.",
      register_vehicle1_title: "Vehículo 1", register_vehicle2_title: "Vehículo 2", register_vehicle2_sub: "Solo si esta empresa tiene un segundo vehículo — si no, déjalo en blanco.",
      register_plate: "Matrícula",
      register_driver1_title: "Conductor 1", register_driver2_title: "Conductor 2", register_driver2_sub: "Solo si esta empresa tiene un segundo conductor — si no, déjalo en blanco.",
      register_driver_name: "Nombre del conductor",
      register_other_title: "Otro documento", register_other_sub: "Opcional — cualquier cosa que no encaje arriba.", register_other_desc: "¿Qué es este documento?",
      register_hero_eyebrow: "Red de socios", register_hero_headline: "Tu flota, conectada.",
      register_hero_prop1: "Los pedidos llegan directo a tu panel: aceptas o rechazas, sin pujas.",
      register_hero_prop2: "Regístrate una vez y añade cada ciudad y aeropuerto que cubren tus vehículos.",
      register_hero_prop3: "Sube los documentos una vez y sigue el estado de revisión de cada uno.",
      register_submit_btn: "Crear cuenta",
      register_next_note: "A continuación: inicia sesión y añade tus vehículos, conductores y documentos desde el panel.",
      register_success_title: "Solicitud enviada", register_goto_login: "Ir a iniciar sesión",

      dash_orders_title: "Pedidos", dash_orders_sub: "Pedidos que te asignó el administrador. Acepta o rechaza antes de que se le pregunte a otro.",
      dash_company_title: "Empresa", dash_company_sub: "El perfil de tu empresa y los documentos que tenemos registrados.",
      dash_fleet_title: "Flota", dash_fleet_sub: "Gestiona tus vehículos y conductores. Haz clic en una tarjeta para editar los detalles y documentos.",
      dash_finance_title: "Finanzas", dash_finance_sub: "Tus viajes completados y ganancias. Cada pedido completado (incluidos los no-shows confirmados) se contabiliza aquí automáticamente.",
      fin_export_csv: "Exportar CSV", fin_print: "Imprimir", fin_th_route: "Ruta", fin_th_price: "Precio",

      dash_ridepool_title: "Grupo de viajes", dash_ridepool_sub: "Un feed en vivo de solicitudes de viaje cercanas en tu zona de cobertura.",
      ridepool_locked_title: "El acceso al grupo está bloqueado durante tu prueba",
      ridepool_locked_body: "El grupo abierto de viajes se desbloquea al finalizar tu período de prueba de 30 días. Hasta entonces, solo recibirás los pedidos asignados directamente a ti.",
      ridepool_available_label: "disponibles ahora",
      trial_title: "Período de prueba", trial_sub: "Comienza automáticamente con tu primer pedido completado y dura 30 días.",
      fin_stat_noshows: "No-shows (confirmados)",
      dash_account_title: "Cuenta", dash_account_sub: "Los datos de tu empresa registrados",

      stat_new: "Nuevos", stat_accepted: "Aceptados", stat_completed: "Completados", stat_closed: "Rechazados / cancelados",

      th_order: "N.º de pedido", th_start: "Origen", th_dest: "Destino", th_date: "Fecha", th_time: "Hora",
      th_vehicle: "Vehículo", th_passengers: "Pasajeros", th_price: "Precio", th_action: "Acción",

      empty_new: "No hay pedidos nuevos ahora mismo.", empty_accepted: "Nada en curso ahora mismo.", empty_completed: "Aún no hay pedidos completados.",

      od_trip: "Viaje", od_passenger_price: "Pasajero y precio", od_vehicle_driver: "Vehículo y conductor", od_trip_progress: "Progreso del viaje", od_route_link: "Ruta: recogida → destino",
      fl_date: "Fecha", fl_pickup_time: "Hora de recogida", fl_buffer_time: "Tiempo de espera", fl_vehicle_type: "Tipo de vehículo", fl_vehicles_needed: "Vehículos necesarios", fl_meet_greet: "Cartel de bienvenida",
      tt_title: "Horario del viaje", tt_note: "Siga los horarios indicados", tt_flight: "Llegada del vuelo", tt_buffer: "Margen tras el aterrizaje", tt_pickup: "Hora de recogida", tt_waiting: "Tiempo de espera", tt_min: "min",
      late_cancel_badge: "Cancelación tardía", late_cancel_note: "Cancelado menos de 12 horas antes de la recogida. Este pedido se cuenta como completado y se incluye en tu factura.",
      "sp_badge": "Servicio especial", "sp_choose_btn": "Elegir conductor y vehículo", "sp_banner_title": "Servicio especial", "sp_banner_pick": "Elige un vehículo y un conductor de tu flota. Solo podrás aceptar este pedido después de elegir ambos.", "sp_banner_done": "Puedes cambiar el vehículo y el conductor de este servicio, pero no puedes quitarlos.", "sp_request_label": "Petición especial", "sp_pick_title": "Vehículo y conductor para este servicio", "sp_vehicle_lbl": "Vehículo", "sp_driver_lbl": "Conductor", "sp_required": "Obligatorio", "sp_hint_need": "Elige un vehículo y un conductor para aceptar este pedido.", "sp_no_fleet": "Todavía no tienes vehículos ni conductores en tu Flota. Añádelos primero y vuelve para aceptar este pedido.", "sp_go_fleet": "Abrir Flota", "sp_keep": "Un servicio especial debe mantener un vehículo y un conductor.", "sp_err_accept": "No se pudo aceptar el pedido. Elige un vehículo y un conductor e inténtalo de nuevo.", "ag_modal_title": "Acuerdo de trabajo", "ag_modal_intro": "Lee el acuerdo siguiente. Desplázate hasta el final para activar el botón Confirmar.", "ag_progress": "Desplázate hasta el final para confirmar", "ag_progress_done": "Has llegado al final", "ag_btn_later": "Recordármelo más tarde", "ag_btn_confirm": "Confirmar", "ag_btn_close": "Cerrar", "ag_banner": "Tu acuerdo de trabajo está pendiente de confirmación.", "ag_btn_read": "Leer y confirmar", "ag_accepted": "Acuerdo de trabajo aceptado", "ag_accepted_on": "Aceptado el", "ag_read_again": "Leer el acuerdo", "ag_err": "No se pudo guardar tu confirmación. Inténtalo de nuevo.",
      pc_hidden: "Oculto", pc_hidden_note: "Los datos de contacto del pasajero están ocultos en los viajes completados.",
      tt_cap_flight: "hora de aterrizaje", tt_cap_buffer: "tras el aterrizaje", tt_cap_pickup: "llegada + margen", tt_cap_wait: "en la recogida", tt_help_aria: "¿Qué es el margen?", tt_help_text: "El margen es el tiempo entre el aterrizaje del vuelo y la recogida. Cubre el control de pasaportes y el equipaje. Si el vuelo se retrasa, la hora de recogida se ajusta automáticamente y el conductor ve la nueva hora.",
      rq_btn: "¿Necesita un cambio?", rq_title: "¿Necesita un cambio?", rq_info: "Durante el periodo de prueba no se puede rechazar un pedido. Si el precio no le conviene o algo necesita aclaración, pulse «¿Necesita un cambio?» y el pedido volverá a nosotros.", rq_intro: "Indíquenos el precio que puede aceptar o qué hay que aclarar. El pedido vuelve a nosotros y le responderemos.", rq_what: "¿Qué debe cambiar?", rq_w_price: "Precio", rq_comment: "Detalles", rq_comment_ph: "¿Qué hay que aclarar?", rq_choose: "Seleccione…", rq_send: "Enviar al despachador", rq_cancel: "Cancelar", rq_sent: "Solicitud enviada: el pedido ha vuelto a nosotros. Escríbanos también en el chat de WhatsApp y explique el motivo del cambio para que podamos actualizarlo más rápido.", rq_err: "No se pudo enviar. Inténtelo de nuevo.", rq_need: "Complete todos los campos.", rq_ok: "Entendido", rq_w_details: "Aclarar datos", rq_price: "Precio que puede aceptar",
      btn_accept: "Aceptar", btn_decline: "Rechazar", btn_save: "Guardar", btn_more: "Más", btn_back_to_orders: "Volver a pedidos",
      btn_driver_link: "Enlace para el conductor", driver_link_err: "No se pudo crear el enlace. Inténtelo de nuevo.", driver_link_manual: "Copia este enlace y envíaselo al conductor:",
      no_show_pending: "Reportado como no presentación del pasajero — pendiente de revisión.",
      report_no_show_btn: "Reportar no presentación del pasajero",

      stage_on_the_way: "En camino", stage_arrived: "Llegó al punto de recogida", stage_in_car: "Pasajero a bordo", stage_dropped_off: "Dejado en destino",

      company_details_title: "Datos de la empresa", company_documents_title: "Documentos de la empresa",
      company_documents_sub: "Haz clic en una casilla para subir un documento. Vuelve a hacer clic en cualquier momento para reemplazar el archivo.",
      other_documents_title: "Otros documentos", other_documents_sub: "Cualquier cosa que no encaje en las categorías anteriores",
      save_changes_btn: "Guardar cambios",

      fleet_vehicles_tab: "Vehículos", fleet_drivers_tab: "Conductores",

      account_id_label: "ID de cuenta", account_email_label: "Correo electrónico", account_company_label: "Empresa",
      account_country_label: "País", account_status_label: "Estado", account_since_label: "Miembro desde",
      contact_coverage_title: "Contacto y cobertura", contact_coverage_sub: "Solo lo ve nuestro equipo — mantenlo actualizado para que podamos contactarte y asignarte los pedidos correctos.",
      contact_phone_label: "Teléfono de contacto", city_of_service_label: "Ciudad de servicio", airports_you_cover_label: "Aeropuertos que cubres",
      language_label: "Idioma del panel",

      pending_banner_title: "Tus documentos todavía están en revisión.",
      pending_banner_body: "Puedes usar tu panel, pero no recibirás pedidos hasta que un administrador active tu cuenta.",
      company_doc_alert_title: "Todavía faltan algunos documentos de la empresa",
      company_doc_alert_body: "Súbelos abajo — este aviso desaparecerá cuando un administrador los apruebe.",

      nav_contract: "Contrato", nav_referrals: "Referidos",
      dash_contract_title: "Contrato", dash_contract_sub: "Tu acuerdo de colaboración con nosotros, una vez firmado por ambas partes.",
      dash_referrals_title: "Referidos", dash_referrals_sub: "Invita a otras flotas a unirse. Mientras su cuenta esté activa, ganas el 7% del valor de sus pedidos completados como bono.",
      contract_none: "Tu contrato todavía no se ha subido.", contract_uploaded_on: "Subido", btn_download: "Descargar",
      contract_confirm_btn: "Confirmar", contract_confirmed_badge: "Confirmado",
      contract_confirm_alert_title: "Confirma que has revisado este contrato",
      contract_confirm_alert_body: "Al hacer clic en Confirmar se registra que lo has leído y lo aceptas — no afecta a nada más de tu cuenta.",
      ref_link_title: "Tu enlace de referido", copy_btn: "Copiar", copied_label: "¡Copiado!",
      ref_list_title: "Tus referidos", ref_none: "Todavía nadie — comparte tu enlace de arriba.",
      ref_awaiting_review: "Esperando revisión de documentos", ref_trial_day: "Prueba · día", ref_active: "Activo", ref_earned_label: "ganado",
      fin_stat_referral_bonus: "Bono de referidos",
      invoice_during_trial: "Durante la prueba", invoice_trial_ended: "Prueba finalizada",
      btn_generate_invoice: "Generar factura", btn_view_invoice: "Ver factura",
      invoice_note_trial: "Disponible cuando finalice tu período de prueba.",
      invoice_note_needs_details: "Primero guarda tus datos de pago en Cuenta.",
      invoice_err_missing_billing: "Los datos de facturación todavía no están configurados — contáctanos.",
      invoice_err_missing_payment: "Primero guarda tus datos de pago en Cuenta.",
      invoice_err_generic: "No se pudo generar la factura. Inténtalo de nuevo.",
      invoice_send_err_not_configured: "El envío de correos aún no está configurado — la factura no se envió. Contáctanos.",
      invoice_send_err_generic: "No se pudo enviar la factura por correo. Inténtalo de nuevo.",
      invoice_modal_title: "Factura", btn_close: "Cerrar", btn_send_invoice: "Enviar factura",
      invoice_status_label: "Estado", invoice_no_label: "N.º", invoice_issued_label: "Emitida",
      invoice_period_label: "Período", invoice_sent_to_label: "Enviada a",
      invoice_party_summary: "Resumen del período de prueba", invoice_party_account: "Cuenta de socio", invoice_party_payto: "Pagar a",
      invoice_th_trip: "Viaje", invoice_th_amount: "Importe", invoice_no_trips: "No hay viajes completados en este período.", invoice_total: "Total",
      invoice_foot_processing: "Normalmente se procesa en 3–7 días hábiles.",
      invoice_foot_after_trial: "Los viajes completados después del período de prueba no se incluyen en esta factura.",
      invoice_status_generated: "Generada", invoice_status_sent: "Enviada", invoice_status_received: "Recibida",
      invoice_status_processing: "En proceso", invoice_status_paid: "Pagada",
      invoice_status_accepted: "Aceptada", btn_download_pdf: "Descargar PDF", btn_print_invoice: "Imprimir", invoice_pdf_err: "No se pudo crear el PDF. Inténtalo de nuevo.",
      invoice_party_supplier: "Proveedor (socio)", invoice_party_billto: "Facturar a",
      pay_details_title: "Datos de pago",
      pay_details_sub: "Se usan para rellenar «pagar a» en tu factura de prueba — complétalos antes de generarla, en Finanzas.",
      pay_holder_label: "Nombre del titular de la cuenta", pay_bank_label: "Nombre del banco", pay_account_label: "IBAN / número de cuenta",
      pay_swift_label: "SWIFT / BIC", pay_currency_label: "Moneda", saved_label: "Guardado.",
      pager_prev: "← Anterior", pager_next: "Siguiente →", pager_label: "Página {page} de {pages}",
    },
    el: {
      nav_orders: "Οι παραγγελίες μου", nav_company: "Εταιρεία", nav_fleet: "Στόλος", nav_finance: "Οικονομικά", nav_ridepool: "Δεξαμενή διαδρομών", nav_account: "Λογαριασμός", nav_today: "Σήμερα",
      nav_incomplete: "Ατελές",
      nav_pricelist: "Τιμοκατάλογος", pl_title: "Τιμοκατάλογος", pl_sub: "Ανεβάστε τις τρέχουσες τιμές σας, ώστε να σας αναθέτουμε τις κατάλληλες παραγγελίες. Μπορείτε να αντικαταστήσετε το αρχείο οποιαδήποτε στιγμή.", pl_banner_title: "Ανεβάστε τον τιμοκατάλογό σας", pl_banner_body: "Τον χρειαζόμαστε για να σας προτείνουμε τις κατάλληλες παραγγελίες. Παίρνει ένα λεπτό.", pl_banner_btn: "Ανέβασμα τιμοκαταλόγου", pl_drop_title: "Κάντε κλικ για να ανεβάσετε τον τιμοκατάλογό σας", pl_drop_hint: "PDF, Excel, Word, JPG ή PNG · έως 20 MB", pl_on_file: "Σε αρχείο", pl_uploaded_on: "Ανέβηκε", pl_replace: "Αντικατάσταση αρχείου", pl_replace_hint: "Μπορείτε να αντικαταστήσετε το αρχείο οποιαδήποτε στιγμή.", pl_uploading: "Ανέβασμα…", pl_saved: "Ο τιμοκατάλογος αποθηκεύτηκε.", pl_err_type: "Αυτός ο τύπος αρχείου δεν υποστηρίζεται. Χρησιμοποιήστε PDF, Excel, Word, JPG ή PNG.", pl_err_size: "Το αρχείο υπερβαίνει τα 20 MB.", pl_err_generic: "Αδυναμία ανεβάσματος αρχείου. Δοκιμάστε ξανά.",
      search_placeholder: "Αναζήτηση με αριθμό παραγγελίας, διαδρομή ή συνεργάτη…",
      today_sub: "Οι διαδρομές σας για σήμερα, ταξινομημένες κατά ώρα παραλαβής.", today_empty: "Δεν υπάρχουν προγραμματισμένες διαδρομές για σήμερα.",
      pay_details_alert_title: "Λείπουν τα στοιχεία πληρωμής", pay_details_alert_body: "Προσθέστε τα τραπεζικά σας στοιχεία παρακάτω — απαιτούνται για τη δημιουργία του τιμολογίου σας.",
      logout: "Αποσύνδεση",

      home_eyebrow: "Πύλη συνεργατών", home_title: "Πύλη συνεργατών στόλου",
      home_lede: "Καταχωρίστε την εταιρεία σας, ανεβάστε τα έγγραφά σας και λάβετε παραγγελίες απευθείας σε εσάς.",
      home_new_title: "Νέος συνεργάτης", home_new_sub: "Δημιουργήστε λογαριασμό, προσθέστε οχήματα και οδηγούς και ανεβάστε τα απαιτούμενα έγγραφα.",
      home_new_btn: "Δημιουργία λογαριασμού συνεργάτη",
      home_existing_title: "Ήδη εγγεγραμμένος", home_existing_sub: "Συνδεθείτε για να δείτε τις παραγγελίες σας και να διαχειριστείτε τα έγγραφά σας.",
      home_existing_btn: "Σύνδεση",
      home_how_title: "Πώς λειτουργεί", home_how_sub: "Όλα όσα χρειάζεται ένας συνεργάτης για να ενεργοποιηθεί και να αρχίσει να λαμβάνει παραγγελίες.",
      home_f1_title: "Άμεση ανάθεση παραγγελιών", home_f1_body: "Οι παραγγελίες πηγαίνουν απευθείας στον πίνακά σας. Αποδεχτείτε ή απορρίψτε πριν ρωτηθεί κάποιος άλλος — χωρίς δημοπρασίες, χωρίς μεσάζοντες.",
      home_f2_title: "Κάλυψη σε πολλές χώρες", home_f2_body: "Εγγραφείτε μία φορά και καταχωρίστε κάθε πόλη και αεροδρόμιο που πραγματικά καλύπτουν τα οχήματά σας.",
      home_f3_title: "Σαφής παρακολούθηση εγγράφων", home_f3_body: "Ανεβάστε τα έγγραφα οχημάτων και οδηγών μία φορά και παρακολουθήστε την κατάσταση ελέγχου για κάθε θέση μέσα από τον λογαριασμό σας.",

      login_eyebrow: "Πύλη συνεργατών", login_title: "Σύνδεση",
      login_lede_pre: "Δεν έχετε εγγραφεί ακόμα; ", login_lede_link: "Δημιουργήστε λογαριασμό συνεργάτη", login_lede_post: ".",
      login_email: "Email", login_password: "Κωδικός πρόσβασης", login_btn: "Σύνδεση",

      register_eyebrow: "Εγγραφή συνεργάτη", register_title: "Δημιουργήστε τον λογαριασμό συνεργάτη σας",
      register_lede_pre: "Καταχωρίστε τον λογαριασμό της εταιρείας σας. Θα προσθέσετε οχήματα, οδηγούς και έγγραφα από τον πίνακά σας αμέσως μετά τη σύνδεση. Έχετε ήδη εγγραφεί; ",
      register_lede_link: "Σύνδεση", register_lede_post: ".",
      register_section_account_title: "Εταιρεία και λογαριασμός", register_section_account_sub: "Χρησιμοποιείται για σύνδεση στον πίνακα συνεργάτη αμέσως μετά την εγγραφή.",
      register_company_name: "Όνομα εταιρείας", register_email: "Email", register_phone: "Τηλέφωνο επικοινωνίας", register_password: "Κωδικός πρόσβασης",
      register_country: "Χώρα", register_city: "Πόλη εξυπηρέτησης",
      register_airports_label: "Αεροδρόμια που καλύπτετε", register_airports_sub: "Επιλέξτε χώρα και πόλη παραπάνω, έπειτα αναζητήστε και προσθέστε κάθε αεροδρόμιο που εξυπηρετεί η εταιρεία σας.",
      register_vehicle1_title: "Όχημα 1", register_vehicle2_title: "Όχημα 2", register_vehicle2_sub: "Μόνο αν η εταιρεία έχει δεύτερο όχημα — διαφορετικά αφήστε το κενό.",
      register_plate: "Αριθμός πινακίδας",
      register_driver1_title: "Οδηγός 1", register_driver2_title: "Οδηγός 2", register_driver2_sub: "Μόνο αν η εταιρεία έχει δεύτερο οδηγό — διαφορετικά αφήστε το κενό.",
      register_driver_name: "Όνομα οδηγού",
      register_other_title: "Άλλο έγγραφο", register_other_sub: "Προαιρετικό — οτιδήποτε δεν ταιριάζει παραπάνω.", register_other_desc: "Τι είδους έγγραφο είναι αυτό;",
      register_hero_eyebrow: "Δίκτυο συνεργατών", register_hero_headline: "Ο στόλος σας, συνδεδεμένος.",
      register_hero_prop1: "Οι παραγγελίες έρχονται απευθείας στον πίνακά σας — αποδοχή ή απόρριψη, χωρίς προσφορές.",
      register_hero_prop2: "Εγγραφείτε μία φορά και προσθέστε κάθε πόλη και αεροδρόμιο που καλύπτουν τα οχήματά σας.",
      register_hero_prop3: "Ανεβάστε έγγραφα μία φορά και παρακολουθήστε την κατάσταση ελέγχου κάθε θέσης.",
      register_submit_btn: "Δημιουργία λογαριασμού",
      register_next_note: "Επόμενο βήμα: συνδεθείτε και προσθέστε οχήματα, οδηγούς και έγγραφα από τον πίνακα.",
      register_success_title: "Η αίτηση υποβλήθηκε", register_goto_login: "Μετάβαση στη σύνδεση",

      dash_orders_title: "Παραγγελίες", dash_orders_sub: "Παραγγελίες που σας ανέθεσε ο διαχειριστής. Αποδεχτείτε ή απορρίψτε πριν ρωτηθεί κάποιος άλλος.",
      dash_company_title: "Εταιρεία", dash_company_sub: "Το προφίλ της εταιρείας σας και τα έγγραφα που έχουμε καταχωρήσει.",
      dash_fleet_title: "Στόλος", dash_fleet_sub: "Διαχειριστείτε τα οχήματα και τους οδηγούς σας. Κάντε κλικ σε μια κάρτα για να επεξεργαστείτε στοιχεία και έγγραφα.",
      dash_finance_title: "Οικονομικά", dash_finance_sub: "Οι ολοκληρωμένες διαδρομές και τα κέρδη σας. Κάθε ολοκληρωμένη παραγγελία (συμπεριλαμβανομένων των επιβεβαιωμένων no-show) προσμετράται εδώ αυτόματα.",
      fin_export_csv: "Εξαγωγή CSV", fin_print: "Εκτύπωση", fin_th_route: "Διαδρομή", fin_th_price: "Τιμή",

      dash_ridepool_title: "Δεξαμενή διαδρομών", dash_ridepool_sub: "Ζωντανή ροή αιτημάτων διαδρομών κοντά στην περιοχή κάλυψής σας.",
      ridepool_locked_title: "Η πρόσβαση στη δεξαμενή είναι κλειδωμένη κατά τη διάρκεια της δοκιμαστικής περιόδου",
      ridepool_locked_body: "Η ανοιχτή δεξαμενή διαδρομών ξεκλειδώνει μόλις ολοκληρωθεί η 30ήμερη δοκιμαστική περίοδος. Μέχρι τότε, θα λαμβάνετε μόνο παραγγελίες που σας ανατίθενται απευθείας.",
      ridepool_available_label: "διαθέσιμες τώρα",
      trial_title: "Δοκιμαστική περίοδος", trial_sub: "Ξεκινά αυτόματα με την πρώτη ολοκληρωμένη παραγγελία σας και διαρκεί 30 ημέρες.",
      fin_stat_noshows: "Μη εμφανίσεις (επιβεβαιωμένες)",
      dash_account_title: "Λογαριασμός", dash_account_sub: "Τα καταχωρημένα στοιχεία της εταιρείας σας",

      stat_new: "Νέες", stat_accepted: "Αποδεκτές", stat_completed: "Ολοκληρωμένες", stat_closed: "Απορριφθείσες / ακυρωμένες",

      th_order: "Αρ. παραγγελίας", th_start: "Σημείο έναρξης", th_dest: "Προορισμός", th_date: "Ημερομηνία", th_time: "Ώρα",
      th_vehicle: "Όχημα", th_passengers: "Επιβάτες", th_price: "Τιμή", th_action: "Ενέργεια",

      empty_new: "Καμία νέα παραγγελία αυτή τη στιγμή.", empty_accepted: "Τίποτα σε εξέλιξη αυτή τη στιγμή.", empty_completed: "Καμία ολοκληρωμένη παραγγελία ακόμα.",

      od_trip: "Διαδρομή", od_passenger_price: "Επιβάτης & τιμή", od_vehicle_driver: "Όχημα & οδηγός", od_trip_progress: "Πρόοδος διαδρομής", od_route_link: "Διαδρομή: παραλαβή → προορισμός",
      fl_date: "Ημερομηνία", fl_pickup_time: "Ώρα παραλαβής", fl_buffer_time: "Χρόνος αναμονής", fl_vehicle_type: "Τύπος οχήματος", fl_vehicles_needed: "Απαιτούμενα οχήματα", fl_meet_greet: "Πινακίδα υποδοχής",
      tt_title: "Χρονοδιάγραμμα διαδρομής", tt_note: "Τηρήστε τους παρακάτω χρόνους", tt_flight: "Άφιξη πτήσης", tt_buffer: "Περιθώριο μετά την προσγείωση", tt_pickup: "Ώρα παραλαβής", tt_waiting: "Χρόνος αναμονής", tt_min: "λεπτά",
      late_cancel_badge: "Εκπρόθεσμη ακύρωση", late_cancel_note: "Ακυρώθηκε λιγότερο από 12 ώρες πριν την παραλαβή. Η παραγγελία θεωρείται ολοκληρωμένη και περιλαμβάνεται στο τιμολόγιό σας.",
      "sp_badge": "Ειδική διαδρομή", "sp_choose_btn": "Επιλογή οδηγού και οχήματος", "sp_banner_title": "Ειδική διαδρομή", "sp_banner_pick": "Επιλέξτε ένα όχημα και έναν οδηγό από τον στόλο σας. Μπορείτε να αποδεχτείτε την παραγγελία μόνο αφού επιλέξετε και τα δύο.", "sp_banner_done": "Μπορείτε να αλλάξετε το όχημα και τον οδηγό αυτής της διαδρομής, αλλά δεν μπορείτε να τα αφαιρέσετε.", "sp_request_label": "Ειδικό αίτημα", "sp_pick_title": "Όχημα και οδηγός για αυτή τη διαδρομή", "sp_vehicle_lbl": "Όχημα", "sp_driver_lbl": "Οδηγός", "sp_required": "Υποχρεωτικό", "sp_hint_need": "Επιλέξτε όχημα και οδηγό για να αποδεχτείτε την παραγγελία.", "sp_no_fleet": "Δεν έχετε ακόμη οχήματα ή οδηγούς στον Στόλο σας. Προσθέστε τα πρώτα και επιστρέψτε για να αποδεχτείτε την παραγγελία.", "sp_go_fleet": "Άνοιγμα Στόλου", "sp_keep": "Μια ειδική διαδρομή πρέπει να έχει όχημα και οδηγό.", "sp_err_accept": "Δεν ήταν δυνατή η αποδοχή της παραγγελίας. Επιλέξτε όχημα και οδηγό και δοκιμάστε ξανά.", "ag_modal_title": "Συμφωνία συνεργασίας", "ag_modal_intro": "Διαβάστε τη συμφωνία παρακάτω. Κάντε κύλιση μέχρι το τέλος για να ενεργοποιηθεί το κουμπί Επιβεβαίωση.", "ag_progress": "Κάντε κύλιση μέχρι το τέλος για να επιβεβαιώσετε", "ag_progress_done": "Φτάσατε στο τέλος", "ag_btn_later": "Υπενθύμιση αργότερα", "ag_btn_confirm": "Επιβεβαίωση", "ag_btn_close": "Κλείσιμο", "ag_banner": "Η συμφωνία συνεργασίας σας περιμένει επιβεβαίωση.", "ag_btn_read": "Ανάγνωση και επιβεβαίωση", "ag_accepted": "Η συμφωνία συνεργασίας έγινε αποδεκτή", "ag_accepted_on": "Αποδεκτή στις", "ag_read_again": "Ανάγνωση της συμφωνίας", "ag_err": "Δεν ήταν δυνατή η αποθήκευση της επιβεβαίωσής σας. Δοκιμάστε ξανά.",
      pc_hidden: "Κρυφό", pc_hidden_note: "Τα στοιχεία επικοινωνίας του επιβάτη είναι κρυφά στις ολοκληρωμένες διαδρομές.",
      tt_cap_flight: "ώρα προσγείωσης", tt_cap_buffer: "μετά την προσγείωση", tt_cap_pickup: "άφιξη + περιθώριο", tt_cap_wait: "στην παραλαβή", tt_help_aria: "Τι είναι το περιθώριο;", tt_help_text: "Το περιθώριο είναι ο χρόνος ανάμεσα στην προσγείωση της πτήσης και την παραλαβή. Καλύπτει τον έλεγχο διαβατηρίων και τις αποσκευές. Αν η πτήση καθυστερήσει, η ώρα παραλαβής μετακινείται αυτόματα και ο οδηγός βλέπει τη νέα ώρα.",
      rq_btn: "Χρειάζεστε αλλαγή;", rq_title: "Χρειάζεστε αλλαγή;", rq_info: "Κατά τη δοκιμαστική περίοδο δεν μπορείτε να απορρίψετε μια παραγγελία. Αν η τιμή δεν σας κάνει ή κάτι χρειάζεται διευκρίνιση, πατήστε «Χρειάζεστε αλλαγή;» και η παραγγελία επιστρέφει σε εμάς.", rq_intro: "Πείτε μας την τιμή που μπορείτε να δεχτείτε ή τι χρειάζεται διευκρίνιση. Η παραγγελία επιστρέφει σε εμάς και θα επικοινωνήσουμε μαζί σας.", rq_what: "Τι πρέπει να αλλάξει;", rq_w_price: "Τιμή", rq_comment: "Λεπτομέρειες", rq_comment_ph: "Τι χρειάζεται διευκρίνιση;", rq_choose: "Επιλέξτε…", rq_send: "Αποστολή στον διεκπεραιωτή", rq_cancel: "Ακύρωση", rq_sent: "Το αίτημα στάλθηκε — η παραγγελία επέστρεψε σε εμάς. Γράψτε μας επίσης στο chat του WhatsApp και εξηγήστε τον λόγο της αλλαγής, ώστε να την ενημερώσουμε πιο γρήγορα.", rq_err: "Η αποστολή απέτυχε. Δοκιμάστε ξανά.", rq_need: "Συμπληρώστε όλα τα πεδία.", rq_ok: "Εντάξει", rq_w_details: "Διευκρίνιση στοιχείων", rq_price: "Τιμή που μπορείτε να δεχτείτε",
      btn_accept: "Αποδοχή", btn_decline: "Απόρριψη", btn_save: "Αποθήκευση", btn_more: "Περισσότερα", btn_back_to_orders: "Πίσω στις παραγγελίες",
      btn_driver_link: "Σύνδεσμος οδηγού", driver_link_err: "Δεν ήταν δυνατή η δημιουργία του συνδέσμου. Δοκιμάστε ξανά.", driver_link_manual: "Αντιγράψτε αυτόν τον σύνδεσμο και στείλτε τον στον οδηγό:",
      no_show_pending: "Αναφέρθηκε ως μη εμφάνιση επιβάτη — σε αναμονή ελέγχου.",
      report_no_show_btn: "Αναφορά μη εμφάνισης επιβάτη",

      stage_on_the_way: "Καθ' οδόν", stage_arrived: "Έφτασε στο σημείο παραλαβής", stage_in_car: "Ο επιβάτης επιβιβάστηκε", stage_dropped_off: "Αποβιβάστηκε",

      company_details_title: "Στοιχεία εταιρείας", company_documents_title: "Έγγραφα εταιρείας",
      company_documents_sub: "Κάντε κλικ σε ένα πλαίσιο για να ανεβάσετε έγγραφο. Κάντε ξανά κλικ οποτεδήποτε για να αντικαταστήσετε το αρχείο.",
      other_documents_title: "Άλλα έγγραφα", other_documents_sub: "Οτιδήποτε δεν ταιριάζει στις παραπάνω κατηγορίες",
      save_changes_btn: "Αποθήκευση αλλαγών",

      fleet_vehicles_tab: "Οχήματα", fleet_drivers_tab: "Οδηγοί",

      account_id_label: "ID λογαριασμού", account_email_label: "Email", account_company_label: "Εταιρεία",
      account_country_label: "Χώρα", account_status_label: "Κατάσταση", account_since_label: "Μέλος από",
      contact_coverage_title: "Επικοινωνία & κάλυψη", contact_coverage_sub: "Ορατό μόνο στην ομάδα μας — κρατήστε το ενημερωμένο ώστε να μπορούμε να επικοινωνούμε μαζί σας και να σας στέλνουμε τις σωστές παραγγελίες.",
      contact_phone_label: "Τηλέφωνο επικοινωνίας", city_of_service_label: "Πόλη εξυπηρέτησης", airports_you_cover_label: "Αεροδρόμια που καλύπτετε",
      language_label: "Γλώσσα πίνακα",

      pending_banner_title: "Τα έγγραφά σας βρίσκονται ακόμη υπό έλεγχο.",
      pending_banner_body: "Μπορείτε να χρησιμοποιείτε τον πίνακά σας, αλλά δεν θα λαμβάνετε παραγγελίες μέχρι ένας διαχειριστής να ενεργοποιήσει τον λογαριασμό σας.",
      company_doc_alert_title: "Λείπουν ακόμη ορισμένα έγγραφα εταιρείας",
      company_doc_alert_body: "Ανεβάστε τα παρακάτω — η ειδοποίηση θα εξαφανιστεί μόλις τα εγκρίνει ένας διαχειριστής.",

      nav_contract: "Σύμβαση", nav_referrals: "Παραπομπές",
      dash_contract_title: "Σύμβαση", dash_contract_sub: "Η σύμβαση συνεργασίας σας μαζί μας, μόλις υπογραφεί από τις δύο πλευρές.",
      dash_referrals_title: "Παραπομπές", dash_referrals_sub: "Προσκαλέστε άλλους στόλους να συμμετάσχουν. Όσο ο λογαριασμός τους παραμένει ενεργός, κερδίζετε 7% της αξίας των ολοκληρωμένων παραγγελιών τους ως μπόνους.",
      contract_none: "Η σύμβασή σας δεν έχει ανέβει ακόμα.", contract_uploaded_on: "Ανέβηκε", btn_download: "Λήψη",
      contract_confirm_btn: "Επιβεβαίωση", contract_confirmed_badge: "Επιβεβαιώθηκε",
      contract_confirm_alert_title: "Παρακαλούμε επιβεβαιώστε ότι έχετε ελέγξει αυτή τη σύμβαση",
      contract_confirm_alert_body: "Κάνοντας κλικ στο Επιβεβαίωση καταγράφεται ότι τη διαβάσατε και την αποδέχεστε — δεν επηρεάζει τίποτα άλλο στον λογαριασμό σας.",
      ref_link_title: "Ο σύνδεσμος παραπομπής σας", copy_btn: "Αντιγραφή", copied_label: "Αντιγράφηκε!",
      ref_list_title: "Οι παραπομπές σας", ref_none: "Κανείς ακόμα — μοιραστείτε τον σύνδεσμό σας παραπάνω.",
      ref_awaiting_review: "Σε αναμονή ελέγχου εγγράφων", ref_trial_day: "Δοκιμή · ημέρα", ref_active: "Ενεργός", ref_earned_label: "κερδήθηκαν",
      fin_stat_referral_bonus: "Μπόνους παραπομπής",
      invoice_during_trial: "Κατά τη δοκιμαστική περίοδο", invoice_trial_ended: "Η δοκιμή έληξε",
      btn_generate_invoice: "Δημιουργία τιμολογίου", btn_view_invoice: "Προβολή τιμολογίου",
      invoice_note_trial: "Διαθέσιμο μόλις λήξει η δοκιμαστική περίοδος.",
      invoice_note_needs_details: "Αποθηκεύστε πρώτα τα στοιχεία πληρωμής σας στον Λογαριασμό.",
      invoice_err_missing_billing: "Τα στοιχεία χρέωσης δεν έχουν ρυθμιστεί ακόμα — επικοινωνήστε μαζί μας.",
      invoice_err_missing_payment: "Αποθηκεύστε πρώτα τα στοιχεία πληρωμής σας στον Λογαριασμό.",
      invoice_err_generic: "Δεν ήταν δυνατή η δημιουργία του τιμολογίου. Δοκιμάστε ξανά.",
      invoice_send_err_not_configured: "Η αποστολή email δεν έχει ρυθμιστεί ακόμη — το τιμολόγιο δεν στάλθηκε. Επικοινωνήστε μαζί μας.",
      invoice_send_err_generic: "Δεν ήταν δυνατή η αποστολή του τιμολογίου. Δοκιμάστε ξανά.",
      invoice_modal_title: "Τιμολόγιο", btn_close: "Κλείσιμο", btn_send_invoice: "Αποστολή τιμολογίου",
      invoice_status_label: "Κατάσταση", invoice_no_label: "Αρ.", invoice_issued_label: "Έκδοση",
      invoice_period_label: "Περίοδος", invoice_sent_to_label: "Εστάλη σε",
      invoice_party_summary: "Σύνοψη δοκιμαστικής περιόδου", invoice_party_account: "Λογαριασμός συνεργάτη", invoice_party_payto: "Πληρωμή σε",
      invoice_th_trip: "Διαδρομή", invoice_th_amount: "Ποσό", invoice_no_trips: "Καμία ολοκληρωμένη διαδρομή σε αυτήν την περίοδο.", invoice_total: "Σύνολο",
      invoice_foot_processing: "Συνήθως επεξεργάζεται εντός 3–7 εργάσιμων ημερών.",
      invoice_foot_after_trial: "Οι διαδρομές που ολοκληρώθηκαν μετά τη δοκιμαστική περίοδο δεν περιλαμβάνονται σε αυτό το τιμολόγιο.",
      invoice_status_generated: "Δημιουργήθηκε", invoice_status_sent: "Εστάλη", invoice_status_received: "Παραλήφθηκε",
      invoice_status_processing: "Σε επεξεργασία", invoice_status_paid: "Πληρώθηκε",
      invoice_status_accepted: "Εγκρίθηκε", btn_download_pdf: "Λήψη PDF", btn_print_invoice: "Εκτύπωση", invoice_pdf_err: "Δεν ήταν δυνατή η δημιουργία του PDF. Δοκιμάστε ξανά.",
      invoice_party_supplier: "Προμηθευτής (συνεργάτης)", invoice_party_billto: "Χρέωση σε",
      pay_details_title: "Στοιχεία πληρωμής",
      pay_details_sub: "Χρησιμοποιούνται για το πεδίο «πληρωμή σε» στο τιμολόγιο δοκιμαστικής περιόδου — συμπληρώστε τα πριν τη δημιουργία, στα Οικονομικά.",
      pay_holder_label: "Όνομα δικαιούχου λογαριασμού", pay_bank_label: "Όνομα τράπεζας", pay_account_label: "IBAN / αριθμός λογαριασμού",
      pay_swift_label: "SWIFT / BIC", pay_currency_label: "Νόμισμα", saved_label: "Αποθηκεύτηκε.",
      pager_prev: "← Προηγ.", pager_next: "Επόμ. →", pager_label: "Σελίδα {page} από {pages}",
    },
    fr: {
      nav_orders: "Mes commandes", nav_company: "Entreprise", nav_fleet: "Flotte", nav_finance: "Finances", nav_ridepool: "Pool de courses", nav_account: "Compte", nav_today: "Aujourd'hui",
      nav_incomplete: "Incomplet",
      nav_pricelist: "Tarifs", pl_title: "Liste de tarifs", pl_sub: "Téléversez vos tarifs actuels pour que nous puissions vous proposer les bonnes courses. Vous pouvez remplacer le fichier à tout moment.", pl_banner_title: "Veuillez téléverser votre liste de tarifs", pl_banner_body: "Nous en avons besoin pour vous proposer les bonnes courses. Cela prend une minute.", pl_banner_btn: "Téléverser la liste de tarifs", pl_drop_title: "Cliquez pour téléverser votre liste de tarifs", pl_drop_hint: "PDF, Excel, Word, JPG ou PNG · jusqu'à 20 Mo", pl_on_file: "Enregistrée", pl_uploaded_on: "Téléversé", pl_replace: "Remplacer le fichier", pl_replace_hint: "Vous pouvez remplacer le fichier à tout moment.", pl_uploading: "Téléversement…", pl_saved: "Liste de tarifs enregistrée.", pl_err_type: "Ce type de fichier n'est pas pris en charge. Utilisez PDF, Excel, Word, JPG ou PNG.", pl_err_size: "Le fichier dépasse 20 Mo.", pl_err_generic: "Impossible de téléverser le fichier. Veuillez réessayer.",
      search_placeholder: "Rechercher par n° de commande, trajet ou partenaire…",
      today_sub: "Vos courses du jour, triées par heure de prise en charge.", today_empty: "Aucune course prévue aujourd'hui.",
      pay_details_alert_title: "Les informations de paiement sont manquantes", pay_details_alert_body: "Ajoutez vos coordonnées bancaires ci-dessous — nécessaires pour générer votre facture.",
      logout: "Déconnexion",

      home_eyebrow: "Portail partenaires", home_title: "Portail partenaires flotte",
      home_lede: "Inscrivez votre entreprise, téléversez vos documents et recevez des commandes qui vous sont directement attribuées.",
      home_new_title: "Nouveau partenaire", home_new_sub: "Créez votre compte, ajoutez vos véhicules et chauffeurs, et téléversez les documents requis.",
      home_new_btn: "Créer un compte partenaire",
      home_existing_title: "Déjà inscrit", home_existing_sub: "Connectez-vous pour voir vos commandes et gérer vos documents.",
      home_existing_btn: "Se connecter",
      home_how_title: "Comment ça marche", home_how_sub: "Tout ce dont un partenaire a besoin pour être actif et commencer à recevoir des commandes.",
      home_f1_title: "Attribution directe des commandes", home_f1_body: "Les commandes arrivent directement sur votre tableau de bord. Acceptez ou refusez avant qu'un autre partenaire ne soit sollicité — sans enchères ni intermédiaire.",
      home_f2_title: "Couverture multi-pays", home_f2_body: "Inscrivez-vous une fois, puis indiquez chaque ville et aéroport réellement couverts par vos véhicules.",
      home_f3_title: "Suivi clair des documents", home_f3_body: "Téléversez une fois les documents des véhicules et des chauffeurs, et suivez le statut de vérification de chaque élément depuis votre compte.",

      login_eyebrow: "Portail partenaires", login_title: "Connexion",
      login_lede_pre: "Pas encore inscrit ? ", login_lede_link: "Créer un compte partenaire", login_lede_post: ".",
      login_email: "Email", login_password: "Mot de passe", login_btn: "Se connecter",

      register_eyebrow: "Inscription partenaire", register_title: "Créez votre compte partenaire",
      register_lede_pre: "Inscrivez le compte de votre entreprise. Vous ajouterez vos véhicules, chauffeurs et documents depuis votre tableau de bord juste après connexion. Déjà inscrit ? ",
      register_lede_link: "Se connecter", register_lede_post: ".",
      register_section_account_title: "Entreprise et compte", register_section_account_sub: "Utilisé pour vous connecter à votre tableau de bord partenaire juste après l'inscription.",
      register_company_name: "Nom de l'entreprise", register_email: "Email", register_phone: "Téléphone de contact", register_password: "Mot de passe",
      register_country: "Pays", register_city: "Ville de service",
      register_airports_label: "Aéroports que vous couvrez", register_airports_sub: "Sélectionnez un pays et une ville ci-dessus, puis recherchez et ajoutez chaque aéroport desservi par votre entreprise.",
      register_vehicle1_title: "Véhicule 1", register_vehicle2_title: "Véhicule 2", register_vehicle2_sub: "Seulement si l'entreprise a un second véhicule — sinon laissez vide.",
      register_plate: "Plaque d'immatriculation",
      register_driver1_title: "Chauffeur 1", register_driver2_title: "Chauffeur 2", register_driver2_sub: "Seulement si l'entreprise a un second chauffeur — sinon laissez vide.",
      register_driver_name: "Nom du chauffeur",
      register_other_title: "Autre document", register_other_sub: "Facultatif — tout ce qui ne correspond pas ci-dessus.", register_other_desc: "De quel document s'agit-il ?",
      register_hero_eyebrow: "Réseau de partenaires", register_hero_headline: "Votre flotte, connectée.",
      register_hero_prop1: "Les commandes arrivent directement dans votre tableau de bord — acceptez ou refusez, sans enchères.",
      register_hero_prop2: "Inscrivez-vous une fois, puis indiquez chaque ville et aéroport couverts par vos véhicules.",
      register_hero_prop3: "Téléchargez les documents une fois et suivez le statut de vérification de chacun.",
      register_submit_btn: "Créer le compte",
      register_next_note: "Ensuite : connectez-vous et ajoutez vos véhicules, chauffeurs et documents depuis le tableau de bord.",
      register_success_title: "Candidature envoyée", register_goto_login: "Aller à la connexion",

      dash_orders_title: "Commandes", dash_orders_sub: "Commandes qui vous sont attribuées par l'administrateur. Acceptez ou refusez avant qu'un autre partenaire ne soit sollicité.",
      dash_company_title: "Entreprise", dash_company_sub: "Le profil de votre entreprise et les documents que nous avons en dossier.",
      dash_fleet_title: "Flotte", dash_fleet_sub: "Gérez vos véhicules et chauffeurs. Cliquez sur une carte pour modifier les détails et documents.",
      dash_finance_title: "Finances", dash_finance_sub: "Vos trajets terminés et vos revenus. Chaque commande terminée (y compris les no-shows confirmés) est comptabilisée ici automatiquement.",
      fin_export_csv: "Exporter en CSV", fin_print: "Imprimer", fin_th_route: "Trajet", fin_th_price: "Prix",

      dash_ridepool_title: "Pool de courses", dash_ridepool_sub: "Un flux en direct des demandes de course à proximité de votre zone de couverture.",
      ridepool_locked_title: "L'accès au pool est verrouillé pendant votre période d'essai",
      ridepool_locked_body: "Le pool ouvert de courses se débloque à la fin de votre période d'essai de 30 jours. D'ici là, vous ne recevrez que les commandes qui vous sont assignées directement.",
      ridepool_available_label: "disponibles maintenant",
      trial_title: "Période d'essai", trial_sub: "Commence automatiquement avec votre première commande terminée et dure 30 jours.",
      fin_stat_noshows: "No-shows (confirmés)",
      dash_account_title: "Compte", dash_account_sub: "Les informations de votre entreprise en dossier",

      stat_new: "Nouvelles", stat_accepted: "Acceptées", stat_completed: "Terminées", stat_closed: "Refusées / annulées",

      th_order: "N° commande", th_start: "Départ", th_dest: "Destination", th_date: "Date", th_time: "Heure",
      th_vehicle: "Véhicule", th_passengers: "Passagers", th_price: "Prix", th_action: "Action",

      empty_new: "Aucune nouvelle commande pour le moment.", empty_accepted: "Rien en cours pour le moment.", empty_completed: "Aucune commande terminée pour le moment.",

      od_trip: "Trajet", od_passenger_price: "Passager & prix", od_vehicle_driver: "Véhicule & chauffeur", od_trip_progress: "Progression du trajet", od_route_link: "Itinéraire : prise en charge → destination",
      fl_date: "Date", fl_pickup_time: "Heure de prise en charge", fl_buffer_time: "Temps d'attente", fl_vehicle_type: "Type de véhicule", fl_vehicles_needed: "Véhicules nécessaires", fl_meet_greet: "Pancarte d'accueil",
      tt_title: "Horaires du trajet", tt_note: "Merci de respecter les horaires ci-dessous", tt_flight: "Arrivée du vol", tt_buffer: "Marge après l'atterrissage", tt_pickup: "Heure de prise en charge", tt_waiting: "Temps d'attente", tt_min: "min",
      late_cancel_badge: "Annulation tardive", late_cancel_note: "Annulée moins de 12 heures avant la prise en charge. Cette commande est comptée comme terminée et figure sur votre facture.",
      "sp_badge": "Course spéciale", "sp_choose_btn": "Choisir chauffeur et véhicule", "sp_banner_title": "Course spéciale", "sp_banner_pick": "Choisissez un véhicule et un chauffeur de votre flotte. Vous ne pourrez accepter cette commande qu’après avoir choisi les deux.", "sp_banner_done": "Vous pouvez changer le véhicule et le chauffeur de cette course, mais pas les retirer.", "sp_request_label": "Demande spéciale", "sp_pick_title": "Véhicule et chauffeur pour cette course", "sp_vehicle_lbl": "Véhicule", "sp_driver_lbl": "Chauffeur", "sp_required": "Obligatoire", "sp_hint_need": "Choisissez un véhicule et un chauffeur pour accepter cette commande.", "sp_no_fleet": "Vous n’avez pas encore de véhicules ni de chauffeurs dans votre Flotte. Ajoutez-les d’abord, puis revenez accepter cette commande.", "sp_go_fleet": "Ouvrir la Flotte", "sp_keep": "Une course spéciale doit garder un véhicule et un chauffeur.", "sp_err_accept": "Impossible d’accepter la commande. Choisissez un véhicule et un chauffeur et réessayez.", "ag_modal_title": "Accord de travail", "ag_modal_intro": "Lisez l’accord ci-dessous. Faites défiler jusqu’à la fin pour activer le bouton Confirmer.", "ag_progress": "Faites défiler jusqu’à la fin pour confirmer", "ag_progress_done": "Vous êtes arrivé à la fin", "ag_btn_later": "Me le rappeler plus tard", "ag_btn_confirm": "Confirmer", "ag_btn_close": "Fermer", "ag_banner": "Votre accord de travail attend votre confirmation.", "ag_btn_read": "Lire et confirmer", "ag_accepted": "Accord de travail accepté", "ag_accepted_on": "Accepté le", "ag_read_again": "Lire l’accord", "ag_err": "Impossible d’enregistrer votre confirmation. Veuillez réessayer.",
      pc_hidden: "Masqué", pc_hidden_note: "Les coordonnées du passager sont masquées pour les trajets terminés.",
      tt_cap_flight: "heure d'atterrissage", tt_cap_buffer: "après l'atterrissage", tt_cap_pickup: "arrivée + marge", tt_cap_wait: "sur place", tt_help_aria: "Qu'est-ce que la marge ?", tt_help_text: "La marge est le temps entre l'atterrissage du vol et la prise en charge. Elle couvre le contrôle des passeports et les bagages. Si le vol est retardé, l'heure de prise en charge se décale automatiquement et le chauffeur voit la nouvelle heure.",
      rq_btn: "Besoin d'une modification ?", rq_title: "Besoin d'une modification ?", rq_info: "Pendant la période d'essai, une course ne peut pas être refusée. Si le prix ne convient pas ou si quelque chose doit être précisé, appuyez sur « Besoin d'une modification ? » et la course nous revient.", rq_intro: "Indiquez le prix que vous pouvez accepter ou ce qu'il faut préciser. La course nous revient et nous vous répondrons.", rq_what: "Que faut-il modifier ?", rq_w_price: "Prix", rq_comment: "Détails", rq_comment_ph: "Que faut-il préciser ?", rq_choose: "Sélectionner…", rq_send: "Envoyer au dispatcheur", rq_cancel: "Annuler", rq_sent: "Demande envoyée — la course nous est retournée. Écrivez-nous aussi dans le chat WhatsApp en expliquant le motif de la modification, afin que nous la mettions à jour plus vite.", rq_err: "Envoi impossible. Réessayez.", rq_need: "Veuillez remplir tous les champs.", rq_ok: "Compris", rq_w_details: "Préciser des informations", rq_price: "Prix que vous pouvez accepter",
      btn_accept: "Accepter", btn_decline: "Refuser", btn_save: "Enregistrer", btn_more: "Plus", btn_back_to_orders: "Retour aux commandes",
      btn_driver_link: "Lien chauffeur", driver_link_err: "Impossible de créer le lien. Veuillez réessayer.", driver_link_manual: "Copiez ce lien et envoyez-le au chauffeur :",
      no_show_pending: "Signalé comme no-show du passager — en attente de vérification.",
      report_no_show_btn: "Signaler un no-show du passager",

      stage_on_the_way: "En route", stage_arrived: "Arrivé au point de prise en charge", stage_in_car: "Passager à bord", stage_dropped_off: "Dépose effectuée",

      company_details_title: "Détails de l'entreprise", company_documents_title: "Documents de l'entreprise",
      company_documents_sub: "Cliquez sur une case pour téléverser un document. Cliquez à nouveau à tout moment pour remplacer le fichier.",
      other_documents_title: "Autres documents", other_documents_sub: "Tout ce qui ne correspond pas aux catégories ci-dessus",
      save_changes_btn: "Enregistrer les modifications",

      fleet_vehicles_tab: "Véhicules", fleet_drivers_tab: "Chauffeurs",

      account_id_label: "ID du compte", account_email_label: "Email", account_company_label: "Entreprise",
      account_country_label: "Pays", account_status_label: "Statut", account_since_label: "Membre depuis",
      contact_coverage_title: "Contact & zone de couverture", contact_coverage_sub: "Visible uniquement par notre équipe — tenez ces informations à jour afin que nous puissions vous contacter et vous attribuer les bonnes commandes.",
      contact_phone_label: "Téléphone de contact", city_of_service_label: "Ville de service", airports_you_cover_label: "Aéroports que vous couvrez",
      language_label: "Langue du tableau de bord",

      pending_banner_title: "Vos documents sont encore en cours de vérification.",
      pending_banner_body: "Vous pouvez utiliser votre tableau de bord, mais vous ne recevrez pas de commandes tant qu'un administrateur n'a pas activé votre compte.",
      company_doc_alert_title: "Certains documents de l'entreprise manquent encore",
      company_doc_alert_body: "Téléversez-les ci-dessous — cet avis disparaîtra une fois qu'un administrateur les aura approuvés.",

      nav_contract: "Contrat", nav_referrals: "Parrainages",
      dash_contract_title: "Contrat", dash_contract_sub: "Votre accord de partenariat avec nous, une fois signé par les deux parties.",
      dash_referrals_title: "Parrainages", dash_referrals_sub: "Invitez d'autres flottes à nous rejoindre. Tant que leur compte reste actif, vous gagnez 7 % de la valeur de leurs commandes terminées en bonus.",
      contract_none: "Votre contrat n'a pas encore été téléversé.", contract_uploaded_on: "Téléversé", btn_download: "Télécharger",
      contract_confirm_btn: "Confirmer", contract_confirmed_badge: "Confirmé",
      contract_confirm_alert_title: "Merci de confirmer que vous avez consulté ce contrat",
      contract_confirm_alert_body: "Cliquer sur Confirmer enregistre que vous l'avez lu et accepté — cela n'affecte rien d'autre sur votre compte.",
      ref_link_title: "Votre lien de parrainage", copy_btn: "Copier", copied_label: "Copié !",
      ref_list_title: "Vos parrainages", ref_none: "Personne pour l'instant — partagez votre lien ci-dessus.",
      ref_awaiting_review: "En attente de vérification des documents", ref_trial_day: "Essai · jour", ref_active: "Actif", ref_earned_label: "gagné",
      fin_stat_referral_bonus: "Bonus de parrainage",
      invoice_during_trial: "Pendant l'essai", invoice_trial_ended: "Essai terminé",
      btn_generate_invoice: "Générer la facture", btn_view_invoice: "Voir la facture",
      invoice_note_trial: "Disponible une fois votre période d'essai terminée.",
      invoice_note_needs_details: "Enregistrez d'abord vos informations de paiement dans Compte.",
      invoice_err_missing_billing: "Les informations de facturation ne sont pas encore configurées — contactez-nous.",
      invoice_err_missing_payment: "Enregistrez d'abord vos informations de paiement dans Compte.",
      invoice_err_generic: "Impossible de générer la facture. Réessayez.",
      invoice_send_err_not_configured: "L'envoi d'emails n'est pas encore configuré — la facture n'a pas été envoyée. Contactez-nous.",
      invoice_send_err_generic: "Impossible d'envoyer la facture par email. Réessayez.",
      invoice_modal_title: "Facture", btn_close: "Fermer", btn_send_invoice: "Envoyer la facture",
      invoice_status_label: "Statut", invoice_no_label: "N°", invoice_issued_label: "Émise",
      invoice_period_label: "Période", invoice_sent_to_label: "Envoyée à",
      invoice_party_summary: "Récapitulatif de la période d'essai", invoice_party_account: "Compte partenaire", invoice_party_payto: "Payer à",
      invoice_th_trip: "Trajet", invoice_th_amount: "Montant", invoice_no_trips: "Aucun trajet terminé pendant cette période.", invoice_total: "Total",
      invoice_foot_processing: "Généralement traité en 3 à 7 jours ouvrés.",
      invoice_foot_after_trial: "Les trajets terminés après la période d'essai ne sont pas inclus dans cette facture.",
      invoice_status_generated: "Générée", invoice_status_sent: "Envoyée", invoice_status_received: "Reçue",
      invoice_status_processing: "En traitement", invoice_status_paid: "Payée",
      invoice_status_accepted: "Acceptée", btn_download_pdf: "Télécharger le PDF", btn_print_invoice: "Imprimer", invoice_pdf_err: "Impossible de créer le PDF. Réessayez.",
      invoice_party_supplier: "Fournisseur (partenaire)", invoice_party_billto: "Facturer à",
      pay_details_title: "Informations de paiement",
      pay_details_sub: "Utilisées pour remplir « payer à » sur votre facture d'essai — renseignez-les avant de la générer, dans Finances.",
      pay_holder_label: "Nom du titulaire du compte", pay_bank_label: "Nom de la banque", pay_account_label: "IBAN / numéro de compte",
      pay_swift_label: "SWIFT / BIC", pay_currency_label: "Devise", saved_label: "Enregistré.",
      pager_prev: "← Préc.", pager_next: "Suiv. →", pager_label: "Page {page} sur {pages}",
    },
    pt: {
      nav_orders: "Meus pedidos", nav_company: "Empresa", nav_fleet: "Frota", nav_finance: "Finanças", nav_ridepool: "Grupo de viagens", nav_account: "Conta", nav_today: "Hoje",
      nav_incomplete: "Incompleto",
      nav_pricelist: "Tabela de preços", pl_title: "Tabela de preços", pl_sub: "Carregue os seus preços atuais para podermos atribuir-lhe os pedidos certos. Pode substituir o ficheiro a qualquer momento.", pl_banner_title: "Carregue a sua tabela de preços", pl_banner_body: "Precisamos dela para lhe oferecer os pedidos certos. Demora um minuto.", pl_banner_btn: "Carregar tabela de preços", pl_drop_title: "Clique para carregar a sua tabela de preços", pl_drop_hint: "PDF, Excel, Word, JPG ou PNG · até 20 MB", pl_on_file: "Em ficheiro", pl_uploaded_on: "Carregado", pl_replace: "Substituir ficheiro", pl_replace_hint: "Pode substituir o ficheiro a qualquer momento.", pl_uploading: "A carregar…", pl_saved: "Tabela de preços guardada.", pl_err_type: "Este tipo de ficheiro não é suportado. Use PDF, Excel, Word, JPG ou PNG.", pl_err_size: "O ficheiro excede 20 MB.", pl_err_generic: "Não foi possível carregar o ficheiro. Tente novamente.",
      search_placeholder: "Pesquisar por n.º de pedido, rota ou parceiro…",
      today_sub: "As suas viagens de hoje, ordenadas por hora de embarque.", today_empty: "Não há viagens agendadas para hoje.",
      pay_details_alert_title: "Faltam os dados de pagamento", pay_details_alert_body: "Adicione os seus dados bancários abaixo — necessários para gerar a sua fatura.",
      logout: "Sair",

      home_eyebrow: "Portal de parceiros", home_title: "Portal de parceiros da frota",
      home_lede: "Registe a sua empresa, carregue os seus documentos e receba pedidos atribuídos diretamente a si.",
      home_new_title: "Novo parceiro", home_new_sub: "Crie a sua conta, adicione os seus veículos e motoristas, e carregue os documentos necessários.",
      home_new_btn: "Criar conta de parceiro",
      home_existing_title: "Já registado", home_existing_sub: "Inicie sessão para ver os seus pedidos e gerir os seus documentos.",
      home_existing_btn: "Iniciar sessão",
      home_how_title: "Como funciona", home_how_sub: "Tudo o que um parceiro precisa para ficar ativo e começar a receber pedidos.",
      home_f1_title: "Atribuição direta de pedidos", home_f1_body: "Os pedidos vão diretamente para o seu painel. Aceite ou recuse antes que outro parceiro seja contactado — sem leilões nem intermediários.",
      home_f2_title: "Cobertura em vários países", home_f2_body: "Registe-se uma vez e indique todas as cidades e aeroportos que os seus veículos realmente cobrem.",
      home_f3_title: "Acompanhamento claro de documentos", home_f3_body: "Carregue os documentos de veículos e motoristas uma vez e acompanhe o estado de revisão de cada um diretamente na sua conta.",

      login_eyebrow: "Portal de parceiros", login_title: "Iniciar sessão",
      login_lede_pre: "Ainda não se registou? ", login_lede_link: "Criar uma conta de parceiro", login_lede_post: ".",
      login_email: "Email", login_password: "Palavra-passe", login_btn: "Iniciar sessão",

      register_eyebrow: "Registo de parceiro", register_title: "Crie a sua conta de parceiro",
      register_lede_pre: "Registe a conta da sua empresa. Irá adicionar os seus veículos, motoristas e documentos no seu painel logo após iniciar sessão. Já está registado? ",
      register_lede_link: "Iniciar sessão", register_lede_post: ".",
      register_section_account_title: "Empresa e conta", register_section_account_sub: "Usado para iniciar sessão no seu painel de parceiro logo após o registo.",
      register_company_name: "Nome da empresa", register_email: "Email", register_phone: "Telefone de contacto", register_password: "Palavra-passe",
      register_country: "País", register_city: "Cidade de serviço",
      register_airports_label: "Aeroportos que cobre", register_airports_sub: "Selecione um país e uma cidade acima, depois procure e adicione todos os aeroportos que a sua empresa serve aí.",
      register_vehicle1_title: "Veículo 1", register_vehicle2_title: "Veículo 2", register_vehicle2_sub: "Só se esta empresa tiver um segundo veículo — caso contrário, deixe em branco.",
      register_plate: "Matrícula",
      register_driver1_title: "Motorista 1", register_driver2_title: "Motorista 2", register_driver2_sub: "Só se esta empresa tiver um segundo motorista — caso contrário, deixe em branco.",
      register_driver_name: "Nome do motorista",
      register_other_title: "Outro documento", register_other_sub: "Opcional — qualquer coisa que não se enquadre acima.", register_other_desc: "Que documento é este?",
      register_hero_eyebrow: "Rede de parceiros", register_hero_headline: "A sua frota, ligada.",
      register_hero_prop1: "Os pedidos chegam diretamente ao seu painel — aceite ou recuse, sem licitações.",
      register_hero_prop2: "Registe-se uma vez e indique todas as cidades e aeroportos que os seus veículos cobrem.",
      register_hero_prop3: "Carregue os documentos uma vez e acompanhe o estado de revisão de cada um.",
      register_submit_btn: "Criar conta",
      register_next_note: "A seguir: inicie sessão e adicione os seus veículos, motoristas e documentos no painel.",
      register_success_title: "Candidatura enviada", register_goto_login: "Ir para iniciar sessão",

      dash_orders_title: "Pedidos", dash_orders_sub: "Pedidos atribuídos a si pelo administrador. Aceite ou recuse antes que outro parceiro seja contactado.",
      dash_company_title: "Empresa", dash_company_sub: "O perfil da sua empresa e os documentos que temos registados.",
      dash_fleet_title: "Frota", dash_fleet_sub: "Faça a gestão dos seus veículos e motoristas. Clique num cartão para editar detalhes e documentos.",
      dash_finance_title: "Finanças", dash_finance_sub: "As suas viagens concluídas e ganhos. Cada pedido concluído (incluindo no-shows confirmados) é contabilizado aqui automaticamente.",
      fin_export_csv: "Exportar CSV", fin_print: "Imprimir", fin_th_route: "Trajeto", fin_th_price: "Preço",

      dash_ridepool_title: "Grupo de viagens", dash_ridepool_sub: "Um feed em tempo real de pedidos de viagem perto da sua área de cobertura.",
      ridepool_locked_title: "O acesso ao grupo está bloqueado durante o seu período de teste",
      ridepool_locked_body: "O grupo aberto de viagens é desbloqueado quando o seu período de teste de 30 dias terminar. Até lá, só receberá pedidos atribuídos diretamente a si.",
      ridepool_available_label: "disponíveis agora",
      trial_title: "Período de teste", trial_sub: "Começa automaticamente com o seu primeiro pedido concluído e dura 30 dias.",
      fin_stat_noshows: "Não comparências (confirmadas)",
      dash_account_title: "Conta", dash_account_sub: "Os dados da sua empresa em registo",

      stat_new: "Novos", stat_accepted: "Aceites", stat_completed: "Concluídos", stat_closed: "Recusados / cancelados",

      th_order: "N.º do pedido", th_start: "Origem", th_dest: "Destino", th_date: "Data", th_time: "Hora",
      th_vehicle: "Veículo", th_passengers: "Passageiros", th_price: "Preço", th_action: "Ação",

      empty_new: "Sem pedidos novos neste momento.", empty_accepted: "Nada em curso neste momento.", empty_completed: "Ainda não há pedidos concluídos.",

      od_trip: "Viagem", od_passenger_price: "Passageiro e preço", od_vehicle_driver: "Veículo e motorista", od_trip_progress: "Progresso da viagem", od_route_link: "Rota: embarque → destino",
      fl_date: "Data", fl_pickup_time: "Hora de recolha", fl_buffer_time: "Tempo de espera", fl_vehicle_type: "Tipo de veículo", fl_vehicles_needed: "Veículos necessários", fl_meet_greet: "Placa de boas-vindas",
      tt_title: "Horários da viagem", tt_note: "Siga os horários abaixo", tt_flight: "Chegada do voo", tt_buffer: "Margem após a aterragem", tt_pickup: "Hora de recolha", tt_waiting: "Tempo de espera", tt_min: "min",
      late_cancel_badge: "Cancelamento tardio", late_cancel_note: "Cancelado menos de 12 horas antes da recolha. Este pedido é contado como concluído e está incluído na sua fatura.",
      "sp_badge": "Viagem especial", "sp_choose_btn": "Escolher motorista e veículo", "sp_banner_title": "Viagem especial", "sp_banner_pick": "Escolha um veículo e um motorista da sua frota. Só poderá aceitar este pedido depois de escolher ambos.", "sp_banner_done": "Pode alterar o veículo e o motorista desta viagem, mas não os pode remover.", "sp_request_label": "Pedido especial", "sp_pick_title": "Veículo e motorista para esta viagem", "sp_vehicle_lbl": "Veículo", "sp_driver_lbl": "Motorista", "sp_required": "Obrigatório", "sp_hint_need": "Escolha um veículo e um motorista para aceitar este pedido.", "sp_no_fleet": "Ainda não tem veículos nem motoristas na sua Frota. Adicione-os primeiro e volte para aceitar este pedido.", "sp_go_fleet": "Abrir Frota", "sp_keep": "Uma viagem especial tem de manter um veículo e um motorista.", "sp_err_accept": "Não foi possível aceitar o pedido. Escolha um veículo e um motorista e tente novamente.", "ag_modal_title": "Acordo de trabalho", "ag_modal_intro": "Leia o acordo abaixo. Desloque-se até ao fim para ativar o botão Confirmar.", "ag_progress": "Desloque-se até ao fim para confirmar", "ag_progress_done": "Chegou ao fim", "ag_btn_later": "Lembrar-me mais tarde", "ag_btn_confirm": "Confirmar", "ag_btn_close": "Fechar", "ag_banner": "O seu acordo de trabalho aguarda a sua confirmação.", "ag_btn_read": "Ler e confirmar", "ag_accepted": "Acordo de trabalho aceite", "ag_accepted_on": "Aceite em", "ag_read_again": "Ler o acordo", "ag_err": "Não foi possível guardar a sua confirmação. Tente novamente.",
      pc_hidden: "Oculto", pc_hidden_note: "Os contactos do passageiro estão ocultos nas viagens concluídas.",
      tt_cap_flight: "hora de aterragem", tt_cap_buffer: "após a aterragem", tt_cap_pickup: "chegada + margem", tt_cap_wait: "no local", tt_help_aria: "O que é a margem?", tt_help_text: "A margem é o tempo entre a aterragem do voo e a recolha. Cobre o controlo de passaportes e a bagagem. Se o voo atrasar, a hora de recolha ajusta-se automaticamente e o motorista vê a nova hora.",
      rq_btn: "Precisa de uma alteração?", rq_title: "Precisa de uma alteração?", rq_info: "Durante o período de teste não é possível recusar uma reserva. Se o preço não servir ou algo precisar de esclarecimento, toque em «Precisa de uma alteração?» e a reserva volta para nós.", rq_intro: "Indique o preço que pode aceitar ou o que precisa de ser esclarecido. A reserva volta para nós e responderemos.", rq_what: "O que deve mudar?", rq_w_price: "Preço", rq_comment: "Detalhes", rq_comment_ph: "O que precisa de ser esclarecido?", rq_choose: "Selecione…", rq_send: "Enviar ao despachante", rq_cancel: "Cancelar", rq_sent: "Pedido enviado — a reserva voltou para nós. Escreva-nos também no chat do WhatsApp e explique o motivo da alteração, para a atualizarmos mais depressa.", rq_err: "Não foi possível enviar. Tente novamente.", rq_need: "Preencha todos os campos.", rq_ok: "Entendido", rq_w_details: "Esclarecer dados", rq_price: "Preço que pode aceitar",
      btn_accept: "Aceitar", btn_decline: "Recusar", btn_save: "Guardar", btn_more: "Mais", btn_back_to_orders: "Voltar aos pedidos",
      btn_driver_link: "Link do motorista", driver_link_err: "Não foi possível criar o link. Tente novamente.", driver_link_manual: "Copie este link e envie ao motorista:",
      no_show_pending: "Reportado como não comparência do passageiro — a aguardar revisão.",
      report_no_show_btn: "Reportar não comparência do passageiro",

      stage_on_the_way: "A caminho", stage_arrived: "Chegou ao local de recolha", stage_in_car: "Passageiro a bordo", stage_dropped_off: "Largada efetuada",

      company_details_title: "Dados da empresa", company_documents_title: "Documentos da empresa",
      company_documents_sub: "Clique numa caixa para carregar um documento. Clique novamente a qualquer momento para substituir o ficheiro.",
      other_documents_title: "Outros documentos", other_documents_sub: "Qualquer coisa que não se enquadre nas categorias acima",
      save_changes_btn: "Guardar alterações",

      fleet_vehicles_tab: "Veículos", fleet_drivers_tab: "Motoristas",

      account_id_label: "ID da conta", account_email_label: "Email", account_company_label: "Empresa",
      account_country_label: "País", account_status_label: "Estado", account_since_label: "Membro desde",
      contact_coverage_title: "Contacto e cobertura", contact_coverage_sub: "Visível apenas para a nossa equipa — mantenha atualizado para podermos contactá-lo e encaminhar os pedidos certos para si.",
      contact_phone_label: "Telefone de contacto", city_of_service_label: "Cidade de serviço", airports_you_cover_label: "Aeroportos que cobre",
      language_label: "Idioma do painel",

      pending_banner_title: "Os seus documentos ainda estão em análise.",
      pending_banner_body: "Pode usar o seu painel, mas não vai receber pedidos até um administrador ativar a sua conta.",
      company_doc_alert_title: "Ainda faltam alguns documentos da empresa",
      company_doc_alert_body: "Carregue-os abaixo — este aviso desaparece assim que um administrador os aprovar.",

      nav_contract: "Contrato", nav_referrals: "Indicações",
      dash_contract_title: "Contrato", dash_contract_sub: "O seu acordo de cooperação connosco, depois de assinado por ambas as partes.",
      dash_referrals_title: "Indicações", dash_referrals_sub: "Convide outras frotas a juntarem-se a nós. Enquanto a conta deles estiver ativa, ganha 7% do valor dos pedidos concluídos como bónus.",
      contract_none: "O seu contrato ainda não foi carregado.", contract_uploaded_on: "Carregado", btn_download: "Descarregar",
      contract_confirm_btn: "Confirmar", contract_confirmed_badge: "Confirmado",
      contract_confirm_alert_title: "Confirme que reviu este contrato",
      contract_confirm_alert_body: "Ao clicar em Confirmar fica registado que o leu e aceita — isto não afeta mais nada na sua conta.",
      ref_link_title: "O seu link de indicação", copy_btn: "Copiar", copied_label: "Copiado!",
      ref_list_title: "As suas indicações", ref_none: "Ainda ninguém — partilhe o seu link acima.",
      ref_awaiting_review: "A aguardar revisão de documentos", ref_trial_day: "Teste · dia", ref_active: "Ativo", ref_earned_label: "ganho",
      fin_stat_referral_bonus: "Bónus de indicação",
      invoice_during_trial: "Durante o teste", invoice_trial_ended: "Teste terminado",
      btn_generate_invoice: "Gerar fatura", btn_view_invoice: "Ver fatura",
      invoice_note_trial: "Disponível quando o seu período de teste terminar.",
      invoice_note_needs_details: "Guarde primeiro os seus dados de pagamento em Conta.",
      invoice_err_missing_billing: "Os dados de faturação ainda não foram configurados — contacte-nos.",
      invoice_err_missing_payment: "Guarde primeiro os seus dados de pagamento em Conta.",
      invoice_err_generic: "Não foi possível gerar a fatura. Tente novamente.",
      invoice_send_err_not_configured: "O envio de emails ainda não está configurado — a fatura não foi enviada. Fale connosco.",
      invoice_send_err_generic: "Não foi possível enviar a fatura por email. Tente novamente.",
      invoice_modal_title: "Fatura", btn_close: "Fechar", btn_send_invoice: "Enviar fatura",
      invoice_status_label: "Estado", invoice_no_label: "N.º", invoice_issued_label: "Emitida",
      invoice_period_label: "Período", invoice_sent_to_label: "Enviada para",
      invoice_party_summary: "Resumo do período de teste", invoice_party_account: "Conta de parceiro", invoice_party_payto: "Pagar a",
      invoice_th_trip: "Viagem", invoice_th_amount: "Valor", invoice_no_trips: "Sem viagens concluídas neste período.", invoice_total: "Total",
      invoice_foot_processing: "Normalmente processada em 3–7 dias úteis.",
      invoice_foot_after_trial: "As viagens concluídas após o período de teste não são incluídas nesta fatura.",
      invoice_status_generated: "Gerada", invoice_status_sent: "Enviada", invoice_status_received: "Recebida",
      invoice_status_processing: "Em processamento", invoice_status_paid: "Paga",
      invoice_status_accepted: "Aceita", btn_download_pdf: "Baixar PDF", btn_print_invoice: "Imprimir", invoice_pdf_err: "Não foi possível criar o PDF. Tente novamente.",
      invoice_party_supplier: "Fornecedor (parceiro)", invoice_party_billto: "Faturar para",
      pay_details_title: "Dados de pagamento",
      pay_details_sub: "Usados para preencher «pagar a» na sua fatura de teste — preencha-os antes de a gerar, em Finanças.",
      pay_holder_label: "Nome do titular da conta", pay_bank_label: "Nome do banco", pay_account_label: "IBAN / número de conta",
      pay_swift_label: "SWIFT / BIC", pay_currency_label: "Moeda", saved_label: "Guardado.",
      pager_prev: "← Anterior", pager_next: "Seguinte →", pager_label: "Página {page} de {pages}",
    },
  };

  function detectDefaultLang() {
    try {
      var nav = (global.navigator && (global.navigator.language || global.navigator.userLanguage)) || "en";
      var code = nav.slice(0, 2).toLowerCase();
      return LANGS.indexOf(code) !== -1 ? code : "en";
    } catch (e) { return "en"; }
  }

  function getLang() {
    try {
      var saved = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (saved && LANGS.indexOf(saved) !== -1) return saved;
    } catch (e) { /* ignore */ }
    return detectDefaultLang();
  }

  function setLang(code) {
    if (LANGS.indexOf(code) === -1) return;
    try { global.localStorage && global.localStorage.setItem(STORAGE_KEY, code); } catch (e) { /* ignore */ }
  }

  function t(key) {
    var lang = getLang();
    var d = DICT[lang] || DICT.en;
    if (d[key] != null) return d[key];
    if (DICT.en[key] != null) return DICT.en[key];
    return key;
  }

  function apply(root) {
    root = root || document;
    var nodes = root.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = t(nodes[i].getAttribute("data-i18n"));
    }
    var htmlNodes = root.querySelectorAll("[data-i18n-html]");
    for (var j = 0; j < htmlNodes.length; j++) {
      htmlNodes[j].innerHTML = t(htmlNodes[j].getAttribute("data-i18n-html"));
    }
    var phNodes = root.querySelectorAll("[data-i18n-placeholder]");
    for (var k = 0; k < phNodes.length; k++) {
      phNodes[k].setAttribute("placeholder", t(phNodes[k].getAttribute("data-i18n-placeholder")));
    }
    var titleNodes = root.querySelectorAll("[data-i18n-title]");
    for (var m = 0; m < titleNodes.length; m++) {
      titleNodes[m].setAttribute("title", t(titleNodes[m].getAttribute("data-i18n-title")));
    }
  }

  function renderLangSwitcher(containerId, onChange) {
    var el = document.getElementById(containerId);
    if (!el) return;
    var current = getLang();
    el.innerHTML = LANGS.map(function (code) {
      return '<option value="' + code + '"' + (code === current ? " selected" : "") + ">" + LANG_NAMES[code] + "</option>";
    }).join("");
    el.addEventListener("change", function () {
      setLang(el.value);
      apply(document);
      if (typeof onChange === "function") onChange(el.value);
    });
  }

  global.I18N = {
    LANGS: LANGS, LANG_NAMES: LANG_NAMES,
    getLang: getLang, setLang: setLang,
    t: t, apply: apply,
    renderLangSwitcher: renderLangSwitcher,
  };
})(typeof window !== "undefined" ? window : this);
