/* Strings for the upgraded Visual Alerts page. English is the reference. Tamil was written with AI help and needs review by a
   native speaker. Hindi covers the main labels only; other Hindi text falls back to English. */
Object.assign(I18N.en, {
  al_off: 'Microphone is off.', al_mic_on: 'Start listening', al_color: 'Flash colour', al_amber: 'Amber', al_red: 'Red', al_blue: 'Blue', al_rate: 'Flash speed', al_thr: 'Alert above this loudness',
  al_green: 'Green', al_white: 'White', al2_green: 'Green', al2_white: 'White',
  al2_active: 'Active profile: {name}', al2_on: 'On', al2_off: 'Off', al2_hc_short: 'high contrast', al2_steady: 'Steady',
  al2_vib_none_short: 'Not supported on this device', al2_voice_none_short: 'Speech is not supported here', al2_auto_short: 'announces automatically', al2_manual_short: 'manual only', al2_no_voice_short: 'No voice for this language on this device',
  al2_slow: 'Slow (1 a second)', al2_medium: 'Medium (2 a second)', al2_fast: 'Fast (3 a second, the safe maximum)',
  al2_p_short: 'Short', al2_p_double: 'Double', al2_p_long: 'Long', al2_p_custom: 'Custom',
  al2_banner: 'Banner at the top', al2_border: 'Screen border', al2_full: 'Full-screen alert',
  al2_pf_home: 'Home', al2_pf_study: 'Study', al2_pf_outdoor: 'Outdoor', al2_pf_emergency: 'Emergency', al2_pf_night: 'Night', al2_active_tag: 'Active',
  al2_unsaved: 'You have unsaved changes.', al2_saved: 'Saved to the {name} profile.', al2_discarded: 'Changes discarded.', al2_discard_q: 'Discard your unsaved changes?',
  al2_vib_none: 'This device or browser cannot vibrate. Phones using Chrome or Firefox on Android usually can. Your other alert types still work.',
  al2_custom_bad: 'Enter 1 to 10 numbers from 10 to 2000, separated by commas, for example 200, 100, 200. The total can be at most 5000.',
  al2_voice_none: 'This browser cannot speak aloud. The alert is still shown on screen.',
  al2_no_voice: 'No {lang} voice was found on this device, so it was not spoken. The alert is still shown. A voice can be added in your device settings.',
  al2_read_aloud: 'Read aloud',
  al2_prof_on: '{name} profile is now active.', al2_prof_made: 'Profile {name} created and active.', al2_prof_renamed: 'Profile renamed to {name}.', al2_prof_deleted: 'Profile {name} deleted.',
  al2_need_name: 'Type a profile name first.', al2_max_prof: 'You can keep up to 12 profiles.', al2_dup_name: 'A profile with that name already exists.', al2_last_prof: 'You need at least one profile.',
  al2_del_q: 'Delete the {name} profile? This cannot be undone.',
  al2_t_visual: 'Visual alert shown.', al2_t_visual_steady: 'Shown as a steady colour, not flashing, because reduced motion is on.', al2_t_vib: 'Vibration sent to your device.', al2_t_vib_blocked: 'Your browser did not allow the vibration. Try again after tapping the page.', al2_t_voice: 'Speaking now.',
  al2_preview_ok: 'Preview shown. Save to keep these settings.', al2_preview_off: 'Visual alerts are switched off in these settings. This preview shows how they would look.',
  al2_need_text: 'Type the alert text first.', al2_none_shown: 'Nothing was shown, because every alert type is switched off in this profile.', al2_shown_with: 'Alert shown with: {m}.',
  al2_hist_cleared: 'History cleared.', al2_hist_empty: 'No alerts yet.', al2_test_cat: 'Test',
  al2_m_visual: 'visual', al2_m_vibration: 'vibration', al2_m_voice: 'voice',
  al2_src_manual: 'by hand', al2_src_test: 'test', al2_src_sound: 'loud sound', al2_src_planner: 'reminder', al2_src_emergency: 'emergency',
  al2_perm_granted: 'Allowed', al2_perm_denied: 'Blocked in your browser settings', al2_perm_prompt: 'Not asked yet', al2_perm_unknown: 'Not known until you start',
  al2_noise_at: 'Loud noise alert at {time} ({why}).', al2_why_sudden: 'sudden jump', al2_why_thr: 'above your limit', al2_stopped_hidden: 'Stopped because this tab was hidden.'
});
Object.assign(I18N.ta, {
  al_off: 'மைக்ரோஃபோன் அணைந்துள்ளது.', al_mic_on: 'கேட்கத் தொடங்கு', al_amber: 'ஆம்பர்', al_red: 'சிவப்பு', al_blue: 'நீலம்', al_mic_off: 'கேட்பதை நிறுத்து', al_listening: 'கேட்டுக்கொண்டிருக்கிறது. ஒலி அளவு மேலே காட்டப்படும்.', al_denied: 'மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. எதுவும் பதிவு செய்யப்படவில்லை.', al_nomic: 'இந்த உலாவியில் மைக்ரோஃபோனைப் பயன்படுத்த முடியாது.', al_banner_close: 'மூடு',
  al_green: 'பச்சை', al_white: 'வெள்ளை', al2_green: 'பச்சை', al2_white: 'வெள்ளை',
  al2_lead: 'இந்தத் தளம் உங்கள் கவனத்தை எப்படிப் பெறுவது என்பதைத் தேர்ந்தெடுங்கள்: பேனர், திரை ஒளிர்வு, அதிர்வு அல்லது குரல். அனைத்தும் இந்தச் சாதனத்தில் சேமிக்கப்படும்.',
  al2_photo: 'ஒளிர்வு சிலருக்கு வலிப்பைத் தூண்டலாம். ஒளிர்வு நீங்கள் இயக்கும் வரை அணைந்தே இருக்கும், வினாடிக்கு 3-க்கு மேல் போகாது, இயக்கக் குறைப்பைத் தேர்ந்தால் நிலையான நிறமாக மாறும்.',
  al2_dash: 'ஸ்மார்ட் எச்சரிக்கை பலகை', al2_active: 'செயலில் உள்ள சுயவிவரம்: {name}', al2_on: 'இயக்கத்தில்', al2_off: 'அணைந்தது',
  al2_visual: 'காட்சி எச்சரிக்கை', al2_vib: 'அதிர்வு', al2_voice: 'குரல்', al2_test_visual: 'காட்சி எச்சரிக்கையைச் சோதி', al2_test_vib: 'அதிர்வைச் சோதி', al2_test_voice: 'குரலைச் சோதி',
  al2_profiles: 'எச்சரிக்கை சுயவிவரங்கள்', al2_prof_note: 'ஒவ்வொரு சுயவிவரத்திற்கும் தனி காட்சி, அதிர்வு, குரல் அமைப்புகள் உண்டு. ஒன்றைத் தேர்ந்தால் அது செயலாகும். கீழே உள்ள அமைப்புகள் செயலில் உள்ள சுயவிவரத்தை மாற்றும்.',
  al2_prof_name: 'சுயவிவரப் பெயர்', al2_prof_new: 'தற்போதைய அமைப்புகளிலிருந்து உருவாக்கு', al2_prof_rename: 'செயலில் உள்ளதன் பெயரை மாற்று', al2_prof_del: 'செயலில் உள்ளதை நீக்கு',
  al2_settings: 'செயலில் உள்ள சுயவிவரத்தைத் தனிப்பயனாக்கு', al2_visual_set: 'காட்சி எச்சரிக்கை', al2_on_visual: 'காட்சி எச்சரிக்கையைக் காட்டு', al2_flash: 'ஒளிர்வை அனுமதி (அணைத்தால் நிலையான நிறம் வரும்)',
  al_color: 'ஒளிர்வு நிறம்', al_rate: 'ஒளிர்வு வேகம்', al2_slow: 'மெதுவாக (வினாடிக்கு 1)', al2_medium: 'நடுத்தரம் (வினாடிக்கு 2)', al2_fast: 'வேகமாக (வினாடிக்கு 3, பாதுகாப்பான உச்சம்)', al2_secs: 'கால அளவு',
  al2_show_as: 'எச்சரிக்கையை இவ்வாறு காட்டு', al2_banner: 'மேலே பேனர்', al2_large: 'பெரிய பேனர் எழுத்து', al2_border: 'திரை விளிம்பு', al2_full: 'முழுத்திரை எச்சரிக்கை', al2_hc: 'அதிக மாறுபாடு எச்சரிக்கை (கருப்பு, வெள்ளை)', al2_hc_short: 'அதிக மாறுபாடு', al2_steady: 'நிலையான',
  al2_vib_set: 'அதிர்வு', al2_on_vib: 'எச்சரிக்கையின் போது அதிரச் செய்', al2_pattern: 'முறை', al2_p_short: 'குறுகிய', al2_p_double: 'இரட்டை', al2_p_long: 'நீண்ட', al2_p_custom: 'தனிப்பயன்',
  al2_custom_pat: 'தனிப்பயன் முறை (மில்லி விநாடிகளில், அதிர்வு பின் இடைவெளி), எ.கா. 200, 100, 200',
  al2_voice_set: 'குரல்', al2_on_voice: 'எச்சரிக்கைகளை உரக்கப் படி', al2_auto: 'எச்சரிக்கை வந்ததும் தானாக அறிவி', al2_vlang: 'குரல் மொழி', al2_rate: 'பேசும் வேகம்', al2_vol: 'ஒலி அளவு',
  al2_preview: 'முன்னோட்டம்', al2_stage_hint: 'உங்கள் எச்சரிக்கை இங்கே தெரியும்', al2_preview_btn: 'இந்த அமைப்புகளை முன்னோட்டம் பார்', al2_save: 'அமைப்புகளைச் சேமி', al2_discard: 'மாற்றங்களை நீக்கு',
  al2_sound: 'உரத்த ஒலிக் கண்காணிப்பு', al2_sound_note: 'இது தோராயமான ஒலி அளவை மட்டுமே காட்டும். எந்த ஒலி என்று இதனால் அறிய முடியாது, எனவே அழைப்பு மணி, எச்சரிக்கை ஒலி, குழந்தை அழுகை, குரல் ஆகியவற்றை அடையாளம் காணாது. ஒலி இந்தச் சாதனத்திலேயே உடனடியாக ஆராயப்படும். பதிவு செய்யப்படாது, சேமிக்கப்படாது, பதிவேற்றப்படாது.',
  al2_level: 'ஒலி அளவு', al_thr: 'இந்த அளவுக்கு மேல் எச்சரி', al2_sudden: 'திடீர் ஒலி உயர்விலும் எச்சரி', al2_perm: 'மைக்ரோஃபோன் அனுமதி', al2_monitor: 'கண்காணிப்பு',
  al2_perm_granted: 'அனுமதிக்கப்பட்டது', al2_perm_denied: 'உலாவி அமைப்புகளில் தடுக்கப்பட்டுள்ளது', al2_perm_prompt: 'இன்னும் கேட்கப்படவில்லை', al2_perm_unknown: 'தொடங்கும் வரை தெரியாது',
  al2_cats: 'அறிவிப்பு வகையைச் சோதிக்க', al2_cats_note: 'இந்தப் பொத்தான்கள் செயலில் உள்ள சுயவிவரத்துடன் எச்சரிக்கையைக் கையால் தூண்டும். அழைப்பு, அழைப்பு மணி, நேரக்கணிப்பான், செய்தி ஆகியவற்றை இந்தப் பக்கம் தானாகக் கண்டறிய முடியாது. உரத்த சத்தம் மட்டுமே தானாகச் சோதிக்கப்படும்.',
  al2_custom_msg: 'தனிப்பயன் எச்சரிக்கை உரை', al2_custom_go: 'தனிப்பயன் எச்சரிக்கையைக் காட்டு',
  al2_history: 'எச்சரிக்கை வரலாறு', al2_hist_note: 'கடைசி 50 எச்சரிக்கைகள், இந்தச் சாதனத்தில் மட்டும். வகை, நேரம், முறை மட்டுமே சேமிக்கப்படும். உங்கள் தனிப்பயன் உரை சேமிக்கப்படாது.', al2_hist_clear: 'வரலாற்றை அழி',
  al2_pf_home: 'வீடு', al2_pf_study: 'படிப்பு', al2_pf_outdoor: 'வெளியே', al2_pf_emergency: 'அவசரம்', al2_pf_night: 'இரவு', al2_active_tag: 'செயலில்',
  al2_unsaved: 'சேமிக்கப்படாத மாற்றங்கள் உள்ளன.', al2_saved: '{name} சுயவிவரத்தில் சேமிக்கப்பட்டது.', al2_discarded: 'மாற்றங்கள் நீக்கப்பட்டன.', al2_discard_q: 'சேமிக்கப்படாத மாற்றங்களை நீக்கவா?',
  al2_vib_none: 'இந்தச் சாதனம் அல்லது உலாவி அதிர முடியாது. ஆண்ட்ராய்டில் Chrome அல்லது Firefox பொதுவாக அதிரும். மற்ற எச்சரிக்கை வகைகள் வேலை செய்யும்.',
  al2_voice_none: 'இந்த உலாவியால் உரக்கப் பேச முடியாது. எச்சரிக்கை திரையில் காட்டப்படும்.',
  al2_no_voice: '{lang} குரல் இந்தச் சாதனத்தில் இல்லை, எனவே பேசப்படவில்லை. எச்சரிக்கை திரையில் காட்டப்படும்.',
  al2_read_aloud: 'உரக்கப் படி', al2_no_voice_short: 'இந்த மொழிக்குக் குரல் இல்லை', al2_vib_none_short: 'இந்தச் சாதனத்தில் ஆதரவு இல்லை', al2_voice_none_short: 'பேச்சு ஆதரவு இல்லை', al2_auto_short: 'தானாக அறிவிக்கும்', al2_manual_short: 'கைமுறை மட்டும்',
  al2_prof_on: '{name} சுயவிவரம் இப்போது செயலில் உள்ளது.', al2_prof_made: '{name} சுயவிவரம் உருவாக்கப்பட்டு செயலில் உள்ளது.', al2_prof_renamed: 'சுயவிவரம் {name} என மாற்றப்பட்டது.', al2_prof_deleted: '{name} சுயவிவரம் நீக்கப்பட்டது.',
  al2_need_name: 'முதலில் சுயவிவரப் பெயரை எழுதுங்கள்.', al2_max_prof: 'அதிகபட்சம் 12 சுயவிவரங்கள் வைக்கலாம்.', al2_dup_name: 'அந்தப் பெயரில் சுயவிவரம் ஏற்கனவே உள்ளது.', al2_last_prof: 'குறைந்தது ஒரு சுயவிவரம் வேண்டும்.', al2_del_q: '{name} சுயவிவரத்தை நீக்கவா? இதைத் திரும்பப் பெற முடியாது.',
  al2_t_visual: 'காட்சி எச்சரிக்கை காட்டப்பட்டது.', al2_t_visual_steady: 'இயக்கக் குறைப்பு இயக்கத்தில் இருப்பதால் ஒளிராமல் நிலையான நிறமாகக் காட்டப்பட்டது.', al2_t_vib: 'அதிர்வு உங்கள் சாதனத்திற்கு அனுப்பப்பட்டது.', al2_t_vib_blocked: 'உங்கள் உலாவி அதிர்வை அனுமதிக்கவில்லை. பக்கத்தைத் தொட்டுவிட்டு மீண்டும் முயலுங்கள்.', al2_t_voice: 'இப்போது பேசுகிறது.',
  al2_preview_ok: 'முன்னோட்டம் காட்டப்பட்டது. இந்த அமைப்புகளை வைத்துக்கொள்ள சேமியுங்கள்.', al2_preview_off: 'இந்த அமைப்புகளில் காட்சி எச்சரிக்கைகள் அணைந்துள்ளன. இது எப்படி இருக்கும் என்பதை முன்னோட்டம் காட்டுகிறது.',
  al2_need_text: 'முதலில் எச்சரிக்கை உரையை எழுதுங்கள்.', al2_none_shown: 'இந்தச் சுயவிவரத்தில் எல்லா எச்சரிக்கை வகைகளும் அணைந்துள்ளதால் எதுவும் காட்டப்படவில்லை.', al2_shown_with: 'எச்சரிக்கை காட்டப்பட்ட முறை: {m}.',
  al2_hist_cleared: 'வரலாறு அழிக்கப்பட்டது.', al2_hist_empty: 'இன்னும் எச்சரிக்கைகள் இல்லை.', al2_test_cat: 'சோதனை',
  al2_m_visual: 'காட்சி', al2_m_vibration: 'அதிர்வு', al2_m_voice: 'குரல்', al2_src_manual: 'கையால்', al2_src_test: 'சோதனை', al2_src_sound: 'உரத்த ஒலி', al2_src_planner: 'நினைவூட்டல்', al2_src_emergency: 'அவசரம்',
  al2_noise_at: '{time} மணிக்கு உரத்த சத்த எச்சரிக்கை ({why}).', al2_why_sudden: 'திடீர் உயர்வு', al2_why_thr: 'உங்கள் வரம்புக்கு மேல்', al2_stopped_hidden: 'இந்தத் தாவல் மறைந்ததால் நிறுத்தப்பட்டது.'
});
if (I18N.hi) Object.assign(I18N.hi, {
  al_green: 'हरा', al_white: 'सफ़ेद', al2_green: 'हरा', al2_white: 'सफ़ेद',
  al2_dash: 'स्मार्ट अलर्ट डैशबोर्ड', al2_visual: 'दृश्य अलर्ट', al2_vib: 'कंपन', al2_voice: 'आवाज़', al2_on: 'चालू', al2_off: 'बंद',
  al2_test_visual: 'दृश्य अलर्ट जाँचें', al2_test_vib: 'कंपन जाँचें', al2_test_voice: 'आवाज़ जाँचें',
  al2_profiles: 'अलर्ट प्रोफ़ाइल', al2_preview: 'पूर्वावलोकन', al2_save: 'सेटिंग सहेजें', al2_discard: 'बदलाव हटाएँ',
  al2_sound: 'तेज़ आवाज़ निगरानी', al2_history: 'अलर्ट इतिहास', al2_hist_clear: 'इतिहास साफ़ करें',
  al2_pf_home: 'घर', al2_pf_study: 'पढ़ाई', al2_pf_outdoor: 'बाहर', al2_pf_emergency: 'आपातकाल', al2_pf_night: 'रात', al2_active_tag: 'सक्रिय',
  al2_cats: 'सूचना का प्रकार आज़माएँ', al2_perm: 'माइक्रोफ़ोन अनुमति', al2_monitor: 'निगरानी'
});

/* Visual Alerts dashboard redesign. Tamil was written with AI help and needs review by a native speaker. */
Object.assign(I18N.en, {
  al3_sub: 'Stay aware of important sounds and notifications through visual, vibration and voice alerts.', al3_open_set: 'Alert settings', al3_overview: 'Alert overview', al3_test: 'Test', al3_settings: 'Settings',
  al3_prof_note: 'Each profile keeps its own settings. Pick one to use it.', al3_manage: 'Manage profiles', al3_prof_new: 'Create from current settings', al3_prof_rename: 'Rename active', al3_prof_del: 'Delete active',
  al3_dirty: 'Unsaved changes', al3_preview_btn: 'Preview', al3_save: 'Save changes', al3_privacy: 'Shows approximate loudness only. It cannot tell what made a sound. Audio stays on this device: analysed live, never recorded, saved or uploaded.',
  al3_try: 'Try an alert', al3_try_note: 'Triggers an alert by hand with the active profile. This page cannot detect calls, doorbells or messages on its own.', al3_custom_card: 'Custom Alert',
  al3_hist_note: 'Kept on this device only. Only the type, time and method are stored, never your custom text.', al3_view_all: 'View all ({n} more)', al3_show_less: 'Show latest 5', al3_clear_q: 'Clear all alert history? This cannot be undone.',
  al3_set_title: 'Alert settings', al3_close: 'Close settings', al3_cat_aria: 'Settings category', al3_done: 'Done', al3_editing: 'Editing the {name} profile.',
  al3_dirty_hint: 'You have unsaved changes. Use Save changes in the Live alert preview card, or Discard changes.', al3_mic_live: 'Microphone on',
  al3_pd_home: 'Everyday use at home', al3_pd_study: 'Quiet, steady banner', al3_pd_outdoor: 'High contrast and voice', al3_pd_emergency: 'Flashing, full screen, voice', al3_pd_night: 'Soft amber, no sound', al3_pd_custom: 'Your own profile'
});
Object.assign(I18N.ta, {
  al3_sub: 'காட்சி, அதிர்வு மற்றும் குரல் எச்சரிக்கைகள் மூலம் முக்கியமான ஒலிகள் மற்றும் அறிவிப்புகளை அறிந்திருங்கள்.', al3_open_set: 'எச்சரிக்கை அமைப்புகள்', al3_overview: 'எச்சரிக்கை மேலோட்டம்', al3_test: 'சோதி', al3_settings: 'அமைப்புகள்',
  al3_prof_note: 'ஒவ்வொரு சுயவிவரமும் தனது அமைப்புகளை வைத்திருக்கும். பயன்படுத்த ஒன்றைத் தேர்ந்தெடுங்கள்.', al3_manage: 'சுயவிவரங்களை நிர்வகி', al3_prof_new: 'தற்போதைய அமைப்புகளிலிருந்து உருவாக்கு', al3_prof_rename: 'செயலில் உள்ளதை மறுபெயரிடு', al3_prof_del: 'செயலில் உள்ளதை நீக்கு',
  al3_dirty: 'சேமிக்கப்படாத மாற்றங்கள்', al3_preview_btn: 'முன்னோட்டம்', al3_save: 'மாற்றங்களைச் சேமி', al3_privacy: 'தோராயமான ஒலி அளவை மட்டுமே காட்டும். எது ஒலி எழுப்பியது என்பதை அது அறியாது. ஒலி இந்தச் சாதனத்திலேயே நேரடியாகப் பகுப்பாய்வு செய்யப்படும்; பதிவு, சேமிப்பு, பதிவேற்றம் எதுவும் இல்லை.',
  al3_try: 'ஒரு எச்சரிக்கையை முயன்று பார்', al3_try_note: 'செயலில் உள்ள சுயவிவரத்துடன் கையால் ஒரு எச்சரிக்கையைத் தூண்டுகிறது. அழைப்புகள், கதவு மணி அல்லது செய்திகளை இந்தப் பக்கம் தானாகக் கண்டறியாது.', al3_custom_card: 'தனிப்பயன் எச்சரிக்கை',
  al3_hist_note: 'இந்தச் சாதனத்தில் மட்டும் வைக்கப்படும். வகை, நேரம், முறை மட்டுமே சேமிக்கப்படும்; உங்கள் தனிப்பயன் உரை சேமிக்கப்படாது.', al3_view_all: 'அனைத்தையும் காட்டு (மேலும் {n})', al3_show_less: 'சமீபத்திய 5 மட்டும்', al3_clear_q: 'எல்லா எச்சரிக்கை வரலாற்றையும் அழிக்கவா? இதைத் திரும்பப் பெற முடியாது.',
  al3_set_title: 'எச்சரிக்கை அமைப்புகள்', al3_close: 'அமைப்புகளை மூடு', al3_cat_aria: 'அமைப்பு வகை', al3_done: 'முடிந்தது', al3_editing: '{name} சுயவிவரத்தைத் திருத்துகிறீர்கள்.',
  al3_dirty_hint: 'சேமிக்கப்படாத மாற்றங்கள் உள்ளன. நேரடி எச்சரிக்கை முன்னோட்ட அட்டையில் "மாற்றங்களைச் சேமி" அல்லது "மாற்றங்களை நிராகரி" பயன்படுத்துங்கள்.', al3_mic_live: 'மைக்ரோஃபோன் இயங்குகிறது',
  al3_pd_home: 'வீட்டில் தினசரி பயன்பாடு', al3_pd_study: 'அமைதியான, நிலையான பேனர்', al3_pd_outdoor: 'அதிக மாறுபாடு மற்றும் குரல்', al3_pd_emergency: 'ஒளிரும், முழுத்திரை, குரல்', al3_pd_night: 'மென்மையான அம்பர், ஒலி இல்லை', al3_pd_custom: 'உங்கள் சொந்த சுயவிவரம்'
});
if (I18N.hi) Object.assign(I18N.hi, {
  al3_sub: 'दृश्य, कंपन और आवाज़ वाले अलर्ट से ज़रूरी आवाज़ों और सूचनाओं के प्रति सजग रहें।', al3_open_set: 'अलर्ट सेटिंग्स', al3_overview: 'अलर्ट का सारांश', al3_test: 'जाँचें', al3_settings: 'सेटिंग्स',
  al3_manage: 'प्रोफ़ाइल प्रबंधित करें', al3_dirty: 'बिना सहेजे बदलाव', al3_preview_btn: 'पूर्वावलोकन', al3_save: 'बदलाव सहेजें', al3_try: 'अलर्ट आज़माएँ', al3_custom_card: 'कस्टम अलर्ट', al3_done: 'पूरा हुआ', al3_set_title: 'अलर्ट सेटिंग्स',
  al3_pd_home: 'घर पर रोज़ का उपयोग', al3_pd_study: 'शांत, स्थिर बैनर', al3_pd_outdoor: 'ज़्यादा कंट्रास्ट और आवाज़', al3_pd_emergency: 'चमकता, पूरी स्क्रीन, आवाज़', al3_pd_night: 'हल्का एम्बर, बिना आवाज़', al3_pd_custom: 'आपकी अपनी प्रोफ़ाइल', al3_mic_live: 'माइक्रोफ़ोन चालू है'
});
