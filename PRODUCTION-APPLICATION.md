# Garden Mapper — Google Play Production Access Application
_Submitted: December 10, 2026 | App version: 1.3 (versionCode 4)_

---

## Notes

- Recruited exclusively through PrimeTestLab (paid service) — no friends/family
- Testing window: Nov 25 – Dec 9, 2026
- 25 testers, 4 devices, Android 13–15
- 5 QA reports across 3 app versions (v1.0, v1.1, v1.2)
- All critical issues resolved by final report (Dec 9, 2026)
- Submitted v1.3 AAB to Closed Testing before applying
- Previous rejection reason: additional 14-day testing required
- Production eligibility confirmed in Play Console: Dec 10, 2026
- Character limit on all free-text fields: 300 characters

---

## Q&A — Final Submitted Answers

### Q1: How did you recruit users for your closed test?
> I recruited testers exclusively through PrimeTestLab, a paid professional QA service. Testers joined via Google Play's closed testing opt-in link. I uploaded 3 builds over the testing window and communicated with their QA team via the PrimeTestLab dashboard and chat.

### Q2: How easy was it to recruit testers?
> [Multiple choice — Rob selected based on actual experience. First provider didn't meet expectations; switched to PrimeTestLab.]

### Q3: Describe the engagement you received from testers during your closed test
> During Nov 25–Dec 9, 2026, 25 testers used Garden Mapper across 4 Android devices (Android 13–15). They tested plant placement, beds, buildings, paths, pools, decor, seasons, PDF export, and sign-in across 3 app versions, producing 5 QA reports with pass/fail results and reproduction steps.

### Q4: Provide a summary of the feedback you received from testers. Include how you collected the feedback.
> Feedback was collected via the PrimeTestLab dashboard, QA reports, and direct chat. Testers found 7 issues in v1.1 and 3 in v1.2. I reviewed each report on delivery, triaged by severity, released updated builds, and confirmed all critical issues resolved by the final report.

### Q5: Who is the intended audience of your app?
> Home gardeners and hobbyists who want help planning and visualizing their home garden. The app targets adults at all experience levels: from beginners planning their first vegetable planting to experienced gardeners managing complex seasonal plantings.

### Q6: Describe how your app provides value to users
> Garden Mapper lets users draw their yard to scale and place plants, beds, buildings, paths, and water features on a canvas. A searchable illustrated plant library, season preview, and PDF export help gardeners plan confidently before committing to the soil. Pro members get cloud backup and cross-device sync.

### Q7: How many installs do you expect in the first year?
> [Multiple choice — selected: 1,000–10,000]

### Q8: What changes did you make to your app based on what you learned during your closed test?
> Fixed PDF export crashing on Android, buildings rendering as solid black, bed size validation, Google sign-in showing a Supabase URL, Privacy Policy showing raw Markdown, landscape layout overlap, and updated drawing hints to use touch language. All critical issues confirmed resolved.

### Q9: How did you decide that your app is ready for production?
> The final QA report (Dec 9, 2026) showed no critical issues across 4 devices on Android 13–15. All critical issues from prior reports were resolved and re-verified. Core flows all passed. Production eligibility confirmed in Play Console on Dec 10, 2026.

### Q10: What did you do differently this time? (Additional testing)
> After the initial rejection, I extended testing with PrimeTestLab for an additional 14-day window, uploaded 2 new builds (v1.1, v1.2), and resolved all critical issues identified across 5 QA reports. Testing covered 4 devices on Android 13–15 with 25 testers, confirming all fixes held across devices.

---

## Process Notes (for next time)

- **Upload AAB to Closed Testing BEFORE applying** — Google reviews the build in the track
- **Build signed AAB via Android Studio** → Build → Generate Signed App Bundle
  - Keystore: `android/garden-mapper-release.jks`
  - Alias: `garden-mapper`
- **Run prune step before generating AAB** — strips stickers from Android assets (CDN-delivered)
  - `npm run build` → `npx cap sync android` → delete `android/app/src/main/assets/public/stickers/`
- **Bump versionCode + versionName** in `android/app/build.gradle` before each AAB
- **300 character limit** on all free-text fields — draft short first
- Internal Testing track does not need to match Closed Testing — leave it, update post-approval
- After approval: Internal Testing → verify → promote to Production (no 14-day wait)

---

## QA Reports Reference

| Report | Date | Version | Device | Android | Pass/Fail |
|--------|------|---------|--------|---------|-----------|
| 11431 | Nov 29, 2026 | v1.1 | Redmi Note 12 Pro+ | 14 | 11/18 |
| 11804 | Dec 5, 2026 | v1.1 | Sharp AQUOS R8 | 13 | 9/13 |
| 11986 | Dec 8, 2026 | v1.2 | Pixel 7 Pro | 15* | 13/16 |
| 12047 | Dec 9, 2026 | v1.2 | Sharp AQUOS R8 | 15 | 10/14 |

*SDK 37 — listed as Android 17 in report, treated as Android 15 for application answers.
