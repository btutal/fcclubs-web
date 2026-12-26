import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';

const marketingPages = [
    'index.html',
    'pro-stats.html',
    'whats-new.html',
];

const utilityPages = [
    'privacy.html',
    'terms.html',
    'status.html',
];

const websitePages = [...marketingPages, ...utilityPages];

async function read(relativePath) {
    return readFile(new URL(`../${relativePath}`, import.meta.url), 'utf8');
}

test('public pages do not load Google Analytics or Google Fonts before consent', async () => {
    for (const page of websitePages) {
        const html = await read(page);

        assert.doesNotMatch(
            html,
            /https:\/\/www\.googletagmanager\.com\/gtag\/js/,
            `${page} must not load Google Analytics directly`,
        );
        assert.doesNotMatch(
            html,
            /https:\/\/fonts\.(?:googleapis|gstatic)\.com/,
            `${page} must not make a pre-consent Google Fonts request`,
        );
        assert.match(html, /\/src\/analytics-consent\.css/);
        assert.match(html, /\/src\/analytics-consent\.js/);

        for (const externalTab of html.matchAll(/<a\b[^>]*\btarget="_blank"[^>]*>/g)) {
            assert.match(
                externalTab[0],
                /\brel="[^"]*\bnoopener\b[^"]*"/,
                `${page} must protect links that open a new tab`,
            );
        }
    }
});

test('Studio 149 attribution is consistent and keeps FC Clubs support separate', async () => {
    for (const page of [...marketingPages, 'status.html']) {
        const html = await read(page);
        assert.equal((html.match(/class="footer-publisher"/g) ?? []).length, 1, `${page}: publisher attribution`);
        assert.match(html, /Made by <a href="https:\/\/studio149\.dev\/" target="_blank" rel="noopener noreferrer">Studio 149/);
        assert.match(html, /href="https:\/\/studio149\.dev\/impressum\.html" target="_blank" rel="noopener noreferrer">Publisher &amp; Legal<\/a>/);
        assert.match(html, /Unofficial companion app\. Not affiliated with EA Sports\./);
    }

    for (const page of ['privacy.html', 'terms.html']) {
        const html = await read(page);
        assert.match(html, /Berkay Ogulcan Tutal, operating as/);
        assert.match(html, /href="https:\/\/studio149\.dev\/impressum\.html"/);
        assert.match(html, /mailto:support@fcclubs\.app/);
    }

    const homepage = await read('index.html');
    const json = JSON.parse(homepage.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(json['@graph'][0].publisher.alternateName, 'Studio 149');
    assert.equal(json['@graph'][1].author.url, 'https://studio149.dev/');

    const productFacts = await read('public/llms.txt');
    assert.match(productFacts, /## Publisher/);
    assert.match(productFacts, /https:\/\/studio149\.dev\/impressum\.html/);
});

test('support links and issue forms separate private help from public reports', async () => {
    for (const page of [...marketingPages, 'status.html']) {
        const html = await read(page);
        const footer = html.match(/<footer[\s\S]*?<\/footer>/)?.[0];
        assert.match(footer, /href="mailto:support@fcclubs\.app">Email Support Privately<\/a>/, page);
        for (const link of footer.matchAll(/<a [^>]*\/issues\/new[^>]*>([^<]*)<\/a>/g)) {
            assert.match(link[1], /Public/, page);
        }
    }

    const status = await read('status.html');
    const help = status.match(/<dt>Need help\?<\/dt>\s*<dd>([\s\S]*?)<\/dd>/)?.[1];
    assert.match(help, /mailto:support@fcclubs\.app.*report a bug publicly on GitHub/);
    assert.match(help, /Never post logs, IDs or device snapshots/);
    for (const template of ['bug_report', 'feature_request']) {
        const form = await read(`.github/ISSUE_TEMPLATE/${template}.yml`);
        assert.match(form, /body:\s+- type: markdown[\s\S]*This issue is public.*Never post logs, IDs, device snapshots/);
        assert.match(form, /mailto:support@fcclubs\.app/);
        assert.doesNotMatch(form, /Screenshots \/ Logs/);
    }
});

test('analytics loader keeps advertising signals denied', async () => {
    const source = await read('src/analytics-consent.js');

    assert.match(source, /ad_storage:\s*'denied'/);
    assert.match(source, /ad_user_data:\s*'denied'/);
    assert.match(source, /ad_personalization:\s*'denied'/);
    assert.match(source, /'ads_data_redaction',\s*true/);
    assert.match(source, /'url_passthrough',\s*false/);
    assert.match(source, /allow_google_signals:\s*false/);
    assert.match(source, /allow_ad_personalization_signals:\s*false/);
    assert.match(source, /preference === CONSENT_GRANTED[\s\S]*enableAnalytics\(\)/);
    assert.match(source, /addEventListener\('storage'/);
    assert.match(source, /addEventListener\('pageshow'/);
    assert.match(source, /event\.persisted/);
    assert.match(source, /applySyncedConsentPreference/);
    assert.match(source, /setAttribute\('role', 'dialog'\)/);
    assert.match(source, /document\.body\.prepend\(banner\)/);
});

test('privacy policy states the real data scope without operational internals', async () => {
    const privacyPolicy = await read('privacy.html');

    assert.match(privacyPolicy, /Berkay Ogulcan Tutal/);
    assert.match(privacyPolicy, /do not sell personal data/);
    assert.match(privacyPolicy, /do not use personal data for advertising or tracking/);
    assert.match(privacyPolicy, /Sharing analytics and sending crash reports are off by default/);
    assert.match(privacyPolicy, /Share Analytics<\/strong> and <strong>Crash Reporting<\/strong> separately/);
    assert.match(privacyPolicy, /selected club, in-game player name, match context/);
    assert.match(privacyPolicy, /broad region from a masked IP address/);
    assert.match(privacyPolicy, /does not request GPS or precise location/);
    assert.match(privacyPolicy, /does not receive your payment card information/);
    assert.match(privacyPolicy, /Current Android builds do not request the Android Advertising ID/);
    assert.match(privacyPolicy, /iOS app does not request Apple’s Identifier for Advertisers/);
    assert.match(privacyPolicy, /does not require a separate login/);
    assert.match(privacyPolicy, /verified platform-store ownership identifies your Plus report account/);
    assert.match(privacyPolicy, /Data sent by the app is encrypted in transit/);

    assert.match(privacyPolicy, /id="website-analytics"/);
    assert.match(privacyPolicy, /data-analytics-preference="denied"/);
    assert.match(privacyPolicy, /data-analytics-preference="granted"/);
    assert.match(privacyPolicy, /id="data-deletion"/);
    assert.match(privacyPolicy, /Settings &gt; Privacy &gt; Privacy &amp; Data/);
    assert.match(privacyPolicy, /mailto:support@fcclubs\.app/);
    assert.doesNotMatch(privacyPolicy, /not displayed in Settings/);
    assert.match(privacyPolicy, /references are not advertising IDs.*review them in the draft before sending/);
    assert.match(privacyPolicy, /Send the in-app request before uninstalling/i);
});

test('debug access distinguishes sharing an ID from sending optional device details', async () => {
    const policy = await read('privacy.html');
    const section = policy.match(/<h2 id="debug-access">[\s\S]*?(?=<h2)/)?.[0];
    assert.ok(section);
    assert.doesNotMatch(section, /Feedback (?:&amp;|&) Support.*Debug Access/i);
    assert.match(section, /copy just your Firebase installation ID and share it privately with support/);
    assert.match(section, /Review device details.*optional snapshot before copying/);
    assert.match(section, /device model, app version and build, game edition, capture time and Plus status/);
    assert.match(section, /saved club and player names, game platforms and Pro Stats access/);
    assert.match(section, /does not send this snapshot automatically.*only if you share it/);
});

test('Session Analysis distinguishes each new choice from the agreement record, names and input retention', async () => {
    const privacyPolicy = await read('privacy.html');
    const terms = await read('terms.html');
    const analysis = privacyPolicy.match(/<h2 id="session-analysis">[\s\S]*?(?=<h2)/)?.[0];

    assert.ok(analysis, 'Session Analysis has a directly linkable privacy section');
    assert.match(analysis, /FC Clubs<\/strong> receives the in-game display names of players in your squad, including teammates/);
    assert.match(analysis, /previous results against the same opponent/);
    assert.match(analysis, /share a display name.*player’s EA ID, club, platform and game edition.*stays the same across reports/);
    assert.match(analysis, /replace player references and match IDs with labels and remove the numeric club ID/);
    assert.doesNotMatch(analysis, /EA player (?:keys|identifiers)|available player identifiers/);
    assert.match(analysis, /agree before each new analysis, whether it’s free or part of Plus/);
    assert.match(analysis, /Choose <strong>Not Now<\/strong>.*without starting that analysis/);
    assert.match(analysis, /agree and subscribe from Session Analysis.*can start the selected analysis/);
    assert.match(analysis, /records which version of this disclosure you accept.*when you first accept it for your verified account/);
    assert.match(analysis, /Each service environment keeps its own record/);
    assert.match(analysis, /still asks for your choice before the next analysis.*earlier version/);
    assert.match(analysis, /Declining a new analysis doesn’t undo earlier requests/);
    assert.doesNotMatch(analysis, /one data-use agreement|covers later reports|agree once|before checkout unless/i);
    assert.match(analysis, /A store purchase or restore alone does not count as your agreement/);
    assert.match(analysis, /separate from Share Analytics and Crash Reporting/);
    assert.match(analysis, /Fixed test reports do not send the input to OpenAI/);
    assert.match(analysis, /Reopening a saved report is free, does not require a new agreement or active subscription, and does not make another OpenAI generation request/);
    assert.match(analysis, /full analysis input and the request sent to our AI partner for up to 90 days from when FC Clubs first accepts the analysis request/);
    assert.match(analysis, /Saved copies have no automatic expiry and remain readable after your subscription ends/);
    assert.match(analysis, /private copy for offline reading[\s\S]*optional iCloud Sync/);
    assert.match(analysis, /support@fcclubs\.app/);
    assert.doesNotMatch(analysis, /anonymized data|never retain|never store|no personal data/i);
    assert.match(terms, /href="\/privacy\.html#session-analysis"/);
    assert.match(terms, /Where enabled, optional Session Analysis/);
});

test('Session Analysis distinguishes temporary labels, report names and optional model sharing', async () => {
    const policy = await read('privacy.html');
    const terms = await read('terms.html');
    const sharing = policy.match(/<h3 id="openai">[\s\S]*?(?=<h3|<h2)/)?.[0];
    const service = terms.match(/<h2>2\. The Service<\/h2>[\s\S]*?(?=<h2)/)?.[0];
    assert.ok(sharing && service);
    for (const section of [sharing, service]) {
        assert.match(section, /replaces player, club and opponent names with temporary labels for (?:that|each) request/);
        assert.match(section, /(?:restores the names after OpenAI returns the analysis|restores the names in your report)/);
        assert.match(section, /(?:recognize a player from the statistics|statistics could still identify a player)/);
        assert.match(section, /FC Clubs has enabled[\s\S]*sharing/);
        assert.match(section, /OpenAI may use the labeled .*generated responses to .*train its models/);
        assert.doesNotMatch(section, /fully anonymous|never (?:use|train)|no training|zero data retention/i);
    }
    assert.match(sharing, /Earlier requests and responses could include in-game names.*shared for model improvement/);
    assert.match(sharing, /href="https:\/\/help\.openai\.com\/en\/articles\/10306912-/);
    assert.match(policy, /both report generation and <a href="#openai">.*including training/);
    assert.match(policy, /The full input includes in-game names/);
    assert.match(policy, /90-day limits apply to FC Clubs.*OpenAI has its own/);
    assert.match(policy, /OpenAI for optional Session Analysis and <a href="#openai">model improvement/);
    assert.match(policy, /does not by itself confirm deletion of data already shared with OpenAI/);
    assert.doesNotMatch(policy, /They may process only the information needed to provide those services|Display names are not anonymized before this processing/);
    assert.match(service, /agree or choose <strong>Not Now<\/strong> before each new analysis, including a free one/);
});

test('free analysis access and Export consent stay distinct from a new report request', async () => {
    const privacy = await read('privacy.html');
    const terms = await read('terms.html');
    const analysis = privacy.match(/<h2 id="session-analysis">[\s\S]*?(?=<h2)/)?.[0];
    const purchases = terms.match(/<h2>3\. Purchases and Subscriptions<\/h2>[\s\S]*?(?=<h2)/)?.[0];

    for (const section of [analysis, terms]) {
        assert.match(section, /through <strong>Export Session Data<\/strong> and export files without agreeing to AI analysis/);
        assert.doesNotMatch(section, /agreement before checkout|accept.*before.*exporting a file/i);
    }
    assert.match(analysis, /Joining through Export or exporting a file does not request an analysis or send match data to OpenAI/);
    assert.match(purchases, /Where offered on iPhone and iPad, eligible customers can try one Session Analysis free without subscribing/);
    for (const section of [analysis, purchases]) {
        assert.match(section, /may lose access to your free analysis if you reinstall the app or change devices/);
        assert.match(section, /reinstalling does not give the same verified App Store account another free analysis/i);
    }
});

test('export, device access and support explain which identifiers each recipient sees', async () => {
    const policy = await read('privacy.html');
    const analysis = policy.match(/<h2 id="session-analysis">[\s\S]*?(?=<h2)/)?.[0];
    assert.match(analysis, /JSON and Players CSV files include in-game names and EA player IDs/);
    assert.match(analysis, /session’s page.*matching session history and verified access to the report/);
    assert.match(analysis, /App Store records and a device verification ID/);
    assert.match(analysis, /private key stays on your device.*FC Clubs stores the matching public key/);
    assert.match(analysis, /Restoring Plus verifies your purchase.*cannot replace a missing copy once delivery ends or restore missing session history/);
    assert.match(analysis, /Report harmful content.*Open Email.*editable draft/);
    assert.match(analysis, /draft includes a report reference.*remove the reference.*short excerpt of your choice/);
    assert.match(analysis, /once the review copy expires.*reference can identify only records.*delivery status/);
    assert.match(analysis, /leaves out the analysis text and player names[\s\S]*only if you send it.*email address and any reference or excerpt/);
});

test('optional app analytics explains installation links, coverage and scheduled cleanup', async () => {
    const policy = await read('privacy.html');
    const analytics = policy.match(/<h2 id="app-analytics">[\s\S]*?(?=<h2)/)?.[0];
    assert.match(analytics, /Share Analytics.*clubs and player profiles.*favorites.*Plus is active.*linked to your app installation/);
    assert.match(analytics, /While you use the app.*sample.*fails, finds no matches or returns newer results/);
    assert.match(analytics, /your device creates daily summaries.*previous seven complete days/);
    assert.match(analytics, /at least five matches and 50 distinct players on one game platform/);
    assert.match(analytics, /each Monday \(UTC\).*no player names, account numbers or team rosters/);
    assert.match(analytics, /Scheduled cleanup removes refresh samples older than seven days.*player summaries.*cleanup is delayed/);
});

test('iOS crash reporting explains queued uploads, opt-out timing and optional Analytics context', async () => {
    const policy = await read('privacy.html');
    const section = policy.match(/<h2 id="app-analytics">[\s\S]*?(?=<h2)/)?.[0];
    assert.match(section, /installation IDs from Firebase and Crashlytics/);
    assert.match(section, /If you also enable Share Analytics, crash reports may include recent actions/);
    assert.match(section, /On iPhone and iPad.*take full effect the next time you launch the app/);
    assert.match(section, /turn sharing on.*may send reports still waiting on your device/);
    assert.match(section, /turn sharing off.*asks Crashlytics to delete unsent reports.*upload already underway may still finish/);
    assert.match(policy, /href="#app-analytics"/);
    assert.doesNotMatch(policy, /Disabling a feature stops new related submissions/);
});

test('a first analysis offers two notification choices with independent controls on each device', async () => {
    const policy = await read('privacy.html');
    const terms = await read('terms.html');
    const section = policy.match(/<h2 id="notifications">[\s\S]*?(?=<h2)/)?.[0];
    assert.ok(section, 'Notification choices have a directly linkable section');
    assert.match(terms, /href="\/privacy\.html#notifications"/);
    assert.match(section, /Settings &gt; Preferences &gt; Notifications/);
    assert.match(section, /Apple Push Notification service/);
    assert.match(section, /Session Analysis ready[\s\S]*requesting device[\s\S]*saved/);
    assert.match(section, /only for that request/);
    assert.match(section, /alert does not mean your device has downloaded it/);
    assert.match(section, /does not include report text, club names or player names/);
    assert.match(section, /Notify me[\s\S]*allowing notifications in iOS turns on both types shown in the prompt for this device/);
    assert.match(section, /Not now[\s\S]*continue without either/);
    assert.match(section, /turn each type on or off independently/);
    assert.match(section, /report alerts only[\s\S]*updating the app keeps announcements off/);
    assert.match(section, /News &amp; Updates[\s\S]*One switch covers occasional news about Clubs Stats, new features and app releases/);
    assert.match(section, /do not include commercial offers/);
    assert.match(section, /Tap news to open the app\. Tap a release alert for a newer version to open the app’s App Store page/);
    assert.match(section, /TestFlight previews stay in the app/);
    assert.match(section, /Announcements[\s\S]*covered app releases only[\s\S]*still covers releases only[\s\S]*turn <strong>News &amp; Updates<\/strong> off and back on/);
    assert.doesNotMatch(section, /Tap an announcement to open|report alerts and occasional release announcements/);
    assert.match(terms, /report alerts and <strong>News &amp; Updates<\/strong> independently on each device/);
    assert.match(terms, /excludes commercial offers[\s\S]*releases only unless you choose to add news/);
    assert.match(section, /TestFlight[\s\S]*App Store/);
    assert.match(section, /encrypted[\s\S]*same app installation ID[\s\S]*30 days/);
    assert.match(section, /turn off <strong>News &amp; Updates<\/strong>[\s\S]*server confirms[\s\S]*offline/i);
    assert.match(section, /limited opt-out record expires after 30 days/);
    assert.match(section, /delivery status by installation and announcement[\s\S]*Scheduled cleanup[\s\S]*delivery records once they are 90 days old/);
    assert.match(section, /90 days[\s\S]*whether you open/);
    assert.match(section, /href="#data-deletion"/);
});

test('report deletion requires verified explicit support intent and distinguishes retained records and replicas', async () => {
    const privacyPolicy = await read('privacy.html');
    const deletion = privacyPolicy.match(/<h2 id="data-deletion">[\s\S]*?(?=<\/main>)/)?.[0];
    const analysis = privacyPolicy.match(/<h2 id="session-analysis">[\s\S]*?(?=<h2)/)?.[0];

    assert.ok(deletion, 'Deletion requests have a directly linkable section');
    assert.match(analysis, /href="#data-deletion"/);
    assert.match(deletion, /On iOS versions with Session Analysis deletion support/);
    assert.match(deletion, /<strong>Include Session Analyses<\/strong>/);
    assert.match(deletion, /delete installation data includes announcement registrations and delivery records/);
    assert.match(deletion, /Turn off <a href="#notifications">News &amp; Updates<\/a> \(called Announcements in earlier versions\) before requesting deletion/);
    assert.match(deletion, /server-held report bodies and diagnostic inputs.*remaining download and review copies, even if delivery has ended/);
    assert.match(deletion, /first verifies your existing report access/);
    assert.match(deletion, /emailed account name or report ID alone does not establish ownership/);
    assert.match(deletion, /Preparing an email deletes nothing/);
    assert.match(deletion, /confirms the verified accounts and exact server-side scope before erasure/);
    assert.match(deletion, /telemetry-only request does not automatically delete Session Analysis data/);
    assert.match(deletion, /does not cancel Plus or reset usage and spending records/);
    assert.match(deletion, /used complimentary report and original request and receipt metadata/);
    assert.match(deletion, /used complimentary report does not become available again after erasure/);
    assert.match(deletion, /one verified report account does not automatically cover other accounts/);
    assert.match(deletion, /devices, in private iCloud history or in Google Drive backups/);
    assert.match(deletion, /remain readable or return through another device, sync or backup restoration/);
    assert.match(deletion, /confirmation of server erasure refers to active FC Clubs report storage/);
    assert.match(deletion, /does not by itself confirm deletion[\s\S]*provider-managed backups/);
    assert.doesNotMatch(deletion, /all (?:data|copies|accounts) (?:are|will be|is) (?:automatically |immediately )?deleted/i);
    assert.doesNotMatch(deletion, /App Attest|HMAC|Durable Object|CSRF|SQL|API key|access token/i);
});

test('Plus terms separate monthly platform billing, saved access and one-time Pro Stats', async () => {
    const terms = await read('terms.html');
    const purchases = terms.match(/<h2>3\. Purchases and Subscriptions<\/h2>[\s\S]*?(?=<h2)/)?.[0];

    assert.ok(purchases, 'Monthly Plus has an explicit purchase and subscription section');
    assert.match(purchases, /On iOS, Apple’s App Store processes purchases and manages billing; on Android, Google Play does so/);
    assert.match(purchases, /store shows the price and billing period before you confirm/);
    assert.match(purchases, /same platform’s store account/);
    assert.match(purchases, /App Store purchase does not grant Google Play access, or vice versa/);
    assert.match(purchases, /Where offered, FC Clubs Plus is a personal monthly subscription[\s\S]*across your clubs, without a monthly session count limit/);
    assert.match(purchases, /one analysis in English per eligible completed FC27 session and session data exports/);
    assert.match(purchases, /renews automatically each month until cancelled through the store that bills you/);
    assert.match(purchases, /href="https:\/\/support\.apple\.com\/en-us\/118428"/);
    assert.match(purchases, /Google Play subscription, where offered,[\s\S]*href="https:\/\/support\.google\.com\/googleplay\/answer\/7018481\?hl=en"/);
    assert.match(purchases, /Deleting the app does not cancel a subscription/);
    assert.match(purchases, /access to new analyses and exports follows the paid period and entitlement recorded by that store/);
    assert.match(purchases, /reopen copies saved on your device offline for free after your subscription ends/);
    assert.match(purchases, /Cancelling Plus does not automatically delete saved analyses/);
    assert.match(purchases, /Pro Stats is a separate one-time purchase, not included in the Plus subscription/);
    assert.match(purchases, /game-edition and club-slot access rules still apply/);
    assert.doesNotMatch(purchases, /(?:€|EUR|USD|\$|₺)\s*\d|no refunds|non-refundable|tax (?:rate|included)|Plus is available on Android/i);
});

test('limited delivery requires advance notice and preserves earlier recovery promises', async () => {
    for (const page of ['privacy.html', 'terms.html']) {
        const html = await read(page);
        const section = html.match(/<h3 id="report-delivery">[\s\S]*?(?=<h3|<h2)/)?.[0];
        assert.ok(section, page);
        assert.match(section, /applies only to new analyses when the app shows it before generation.*both free and paid analyses/);
        assert.match(section, /first confirmation.*app saved.*seven days after FC Clubs saves the completed report, whichever comes first/);
        assert.match(section, /retry the same download.*(?:does not restart the clock|does not extend the deadline)/);
        assert.match(section, /reports created without this notice.*retains the original result for recovery.*seven-day limit does not apply to them/);
        assert.match(section, /restore access to these reports by verifying your previous Plus purchase, even after your subscription ends/);
        assert.match(section, /href="#regional-availability"/);
        assert.match(html, /matching session history and verified access/);
        assert.match(html, /(?:won’t|don’t) automatically generate a replacement/);
    }
});

test('the first verified device save, iCloud sync and private review have separate consequences', async () => {
    const policy = await read('privacy.html');
    const terms = await read('terms.html');
    assert.match(policy, /read the copy.*account and session before confirming/);
    assert.match(policy, /Opening a screen or receiving an alert does not confirm a save/);
    assert.match(policy, /A local save does not confirm that iCloud has a copy.*lose the only copy/);
    assert.match(policy, /report and session history can reach another device at different times/);
    assert.match(policy, /iCloud Sync is on by default.*setting can sync across your devices/);
    assert.match(policy, /Restart the app on each device to apply changes.*Turning it off leaves copies already in iCloud/);
    assert.match(policy, /separate copy of the report for quality checks and audits for up to 90 days from the time we save the completed report/);
    assert.match(policy, /Only authorized staff.*cannot be used to restore or download a report/);
    assert.match(policy, /record when they open it using a staff reference.*remove this access history with the copy/);
    assert.match(policy, /Retrying does not extend either review period/);
    assert.match(policy, /report reference, completion time, delivery status and any save confirmation time/);
    assert.match(policy, /purchase uses your App Store account.*Syncing reports uses your iCloud account/);
    assert.match(terms, /retry the same download.*without another charge or AI request/);
    assert.match(terms, /restoring Plus cannot bring it back once delivery ends/);
    assert.match(terms, /href="\/privacy\.html#report-delivery"/);
});

test('regional checks explain how access is decided and which features remain available', async () => {
    const policy = await read('privacy.html');
    const terms = await read('terms.html');
    const check = policy.match(/<h2 id="regional-availability">[\s\S]*?(?=<h2)/)?.[0];
    const access = terms.match(/<h3 id="regional-availability">[\s\S]*?(?=<h2)/)?.[0];

    assert.ok(check && access, 'Both pages have a regional availability anchor');
    assert.match(check, /Cloudflare.*IP address.*Ukraine.*approximate region/);
    assert.match(check, /App Store region.*verified Apple transaction/);
    assert.match(check, /Share Analytics turned off/);
    assert.match(check, /don’t use your device’s GPS or request location permission/);
    assert.match(check, /availability check does not store the country or region codes estimated from your connection/);
    assert.match(check, /href="\/terms\.html#regional-availability"/);
    assert.match(access, /href="\/privacy\.html#regional-availability"/);
    assert.match(access, /New Plus subscriptions and new analyses, including the free analysis/);
    assert.match(access, /travel.*unsupported area.*can’t confirm/);
    assert.match(access, /does not cancel your subscription or use up your free analysis/);
    assert.match(access, /free app, open reports already saved on your device and restore eligible purchases/);
    assert.match(access, /Regional restrictions do not extend the delivery deadline/);
    for (const section of [check, access]) {
        assert.match(section, /In mainland China, you can’t start a Plus subscription or generate a new analysis/);
        assert.match(section, /send report text to your device only when we can confirm your connection is outside mainland China/);
        assert.match(section, /applies to pending results and older reports too/);
    }
    assert.match(check, /still read reports already saved on your device/);
    assert.match(access, /Active Plus members can still export session data/);
});

test('marketing pages carry focused search and social metadata', async () => {
    for (const page of marketingPages) {
        const html = await read(page);

        assert.match(html, /<title>[^<]{15,70}<\/title>/, `${page} needs a useful title`);
        assert.match(html, /<meta name="description" content="[^"]{50,170}" \/>/);
        assert.match(html, /<link rel="canonical" href="https:\/\/fcclubs\.app\/[^"]*" \/>/);
        assert.match(html, /<meta property="og:site_name" content="FC Clubs Stats" \/>/);
        assert.match(html, /<meta property="og:title" content="[^"]+" \/>/);
        assert.match(html, /<meta property="og:description" content="[^"]+" \/>/);
        assert.match(html, /<meta property="og:image" content="https:\/\/fcclubs\.app\/assets\/social\/marketing\.jpg" \/>/);
        assert.match(html, /<meta property="og:image:width" content="1200" \/>/);
        assert.match(html, /<meta property="og:image:height" content="630" \/>/);
        assert.match(html, /<meta name="twitter:card" content="summary_large_image" \/>/);
        assert.doesNotMatch(html, /name="robots"[^>]*noindex/);
    }
});

test('utility and legal pages stay available without competing in search', async () => {
    for (const page of utilityPages) {
        const html = await read(page);
        assert.match(html, /<meta name="robots" content="noindex, follow" \/>/);
    }

    const sitemap = await read('public/sitemap.xml');
    assert.match(sitemap, /<loc>https:\/\/fcclubs\.app\/<\/loc>/);
    assert.match(sitemap, /<loc>https:\/\/fcclubs\.app\/pro-stats\.html<\/loc>/);
    assert.match(sitemap, /<loc>https:\/\/fcclubs\.app\/whats-new\.html<\/loc>/);
    assert.doesNotMatch(sitemap, /privacy|terms|status/);
    assert.equal((sitemap.match(/<url>/g) ?? []).length, marketingPages.length);
});

test('structured data is valid and does not claim an unsupported rating', async () => {
    const homepage = await read('index.html');
    const match = homepage.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(match, 'homepage must include JSON-LD');

    const structuredData = JSON.parse(match[1]);
    const graphTypes = structuredData['@graph'].map((entry) => entry['@type']);

    assert.deepEqual(graphTypes, ['WebSite', 'MobileApplication']);
    assert.equal(structuredData['@graph'][1].name, 'FC Clubs Stats');
    assert.equal(structuredData['@graph'][1].offers.price, '0');
    assert.equal(structuredData['@graph'][1].softwareVersion, '27.0.6');
    assert.doesNotMatch(match[1], /aggregateRating|reviewCount|ratingValue/);
});

test('release notes show the current announcement and preserve platform history', async () => {
    const releaseNotes = await read('whats-new.html');
    const releaseStyles = await read('src/whats-new.css');

    assert.match(releaseNotes, /Available on the App Store and Google Play/);
    assert.match(releaseNotes, /v27\.0\.1[\s\S]{0,200}Previous iOS and Android release/);
    assert.match(releaseNotes, /v27\.0\.2[\s\S]{0,200}Previous Android release/);
    assert.match(releaseNotes, /v1\.1\.9[\s\S]{0,200}Previous iOS and Android release/);
    assert.match(releaseNotes, /v27\.0\.6[\s\S]{0,200}Latest release · Available now/);
    const current = releaseNotes.match(/<article class="version-block" id="v2706">[\s\S]*?<\/article>/)?.[0];
    assert.ok(current, '27.0.6 is the current public announcement');
    assert.ok(releaseNotes.indexOf('id="v2706"') < releaseNotes.indexOf('id="v2705"'));
    assert.match(current, /datetime="2026-11-08"/);
    assert.match(current, /27\.0\.6 is live/);
    assert.match(current, /Combine League, Playoffs and Friendly matches in FC27 Session Detail/);
    assert.match(current, /match list and session stats follow your selection; tap All/);
    assert.match(current, /goals, assists and goals \+ assists per match to two decimal places/);
    assert.match(current, /Ratings and total counts keep their existing formats/);
    assert.match(current, /data provider did not supply advanced stats for that match/);
    assert.match(current, /Your purchase stays active/);
    assert.match(current, /Studio 149/);
    assert.match(current, /iOS · Clearer saved-data recovery/);
    assert.doesNotMatch(current, /Preview|Upcoming|Not yet released|27\.0\.[12345]/);
    const previous2705 = releaseNotes.match(/<article class="version-block past" id="v2705">[\s\S]*?<\/article>/)?.[0];
    assert.ok(previous2705, '27.0.5 remains in release history');
    assert.ok(releaseNotes.indexOf('id="v2705"') < releaseNotes.indexOf('id="v2704"'));
    assert.match(previous2705, /Previous iOS and Android release/);
    assert.match(previous2705, /datetime="2026-11-04"/);
    assert.match(previous2705, /iOS and Android · Community app icons/);
    assert.match(previous2705, /Mature Play FC/);
    assert.match(previous2705, /AC Gravitas \(sold separately\)/);
    assert.match(previous2705, /href="https:\/\/contribute\.fcclubs\.app\/"/);
    assert.match(previous2705, /same app store; availability and pricing depend on your store and region/);
    assert.match(previous2705, /Android · Six free icons and Automatic/);
    assert.match(previous2705, /Playoff matches counted once/);
    const previous2704 = releaseNotes.match(/<article class="version-block past" id="v2704">[\s\S]*?<\/article>/)?.[0];
    assert.ok(previous2704, '27.0.4 remains in release history');
    assert.match(previous2704, /Previous iOS and Android release/);
    assert.match(previous2704, /datetime="2026-10-15"/);
    assert.match(previous2704, /iOS · More reliable club setup/);
    assert.match(previous2704, /keeping your current club selected/);
    assert.match(previous2704, /retry without choosing your club and player again/);
    assert.match(previous2704, /Return to an available saved club/);
    assert.match(previous2704, /Android · Purchased Extra Slot setup/);
    assert.match(previous2704, /Fix setup of purchased Extra Slots when adding a club for the first time in FC27/);
    assert.match(previous2704, /England, Scotland and Wales now show their national flags/);
    assert.match(previous2704, /review or remove these details before sending/);
    const previous = releaseNotes.match(/<article class="version-block past" id="v2703">[\s\S]*?<\/article>/)?.[0];
    assert.ok(previous, '27.0.3 remains in release history');
    assert.ok(releaseNotes.indexOf('id="v2703"') < releaseNotes.indexOf('id="v2702"'));
    assert.match(previous, /Previous iOS and Android release/);
    assert.match(previous, /datetime="2026-10-11"/);
    assert.match(previous, /iOS · Reliable match history/);
    assert.match(previous, /Opponent links in saved matches/);
    assert.match(previous, /Android · Optional diagnostics/);
    assert.match(previous, /Quieter Dashboard feedback/);
    assert.doesNotMatch(releaseNotes, /Debug Tools|Backend telemetry|Stable telemetry inspector/);
    assert.doesNotMatch(releaseNotes, /Submitted for review|current App Store release is 27\.0\.0|In preparation|Next 27\.0\.4 build/);
    assert.match(releaseNotes, /Android v27\.0\.0 release notes/);
    assert.match(releaseNotes, /FC26 History stays accessible/);
    assert.doesNotMatch(releaseNotes, /Coming to iOS|not yet available on the App Store/);
    assert.doesNotMatch(releaseNotes, /Coming Soon|upcoming FC Clubs v1\.1\.9/);
    assert.doesNotMatch(releaseNotes, /v1\.1\.8[\s\S]{0,200}Current Version/);
    assert.match(releaseNotes, /iOS v1\.1\.9 release notes/);
    assert.match(releaseNotes, /Android v1\.1\.9 release notes/);
    assert.match(releaseNotes, /Sharper, smoother sharing/);
    assert.match(releaseNotes, /Reliable backups and widgets/);
    assert.match(releaseStyles, /#v119-ios:checked[\s\S]*\.platform-tab-panel-ios/);
    assert.match(releaseStyles, /#v119-android:checked[\s\S]*\.platform-tab-panel-android/);
    assert.match(releaseStyles, /#v270-android:checked[\s\S]*\.platform-tab-panel-android/);
});

test('production pages and assets do not expose internal tooling or stale screenshots', async () => {
    const publicSources = [
        ...websitePages,
        'src/analytics-consent.js',
    ];
    const forbiddenDetails = [
        ['notification delivery detail', /\b(?:Telegram|channel|bot|webhook)\b/i],
        ['backend storage implementation', /\b(?:Cloudflare\s+)?Workers?\s*\+\s*D1\b/i],
        ['backend database implementation', /\bCloudflare\s+(?:Workers?|D1)\b/i],
        ['credential detail', /\b(?:token|process\.env|import\.meta\.env|service[ _-]?account)\b/i],
        ['private key material', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
        ['internal asset path', /\/internal-assets\//],
        ['stale public screenshot path', /\/assets\/screenshots\/v1\.1\.0\//],
        ['obsolete keyword metadata', /<meta name="keywords"/],
        ['generic link text', />\s*Learn more\s*</i],
        ['release-note contributor handle', /\b(?:Requested|Suggested|Thanks) by\b/i],
        ['release-note issue reference', />\s*Issue #\d+\s*</i],
    ];

    for (const sourcePath of publicSources) {
        const source = await read(sourcePath);

        for (const [label, pattern] of forbiddenDetails) {
            assert.doesNotMatch(source, pattern, `${sourcePath} exposes ${label}`);
        }
    }

    const expectedAssets = [
        'public/assets/app-icon.png',
        'public/assets/screenshots/session-recap.webp',
        'public/assets/screenshots/pro-stats.webp',
        'public/assets/social/marketing.jpg',
    ];
    for (const asset of expectedAssets) {
        await assert.doesNotReject(access(new URL(`../${asset}`, import.meta.url)));
    }
});


test('FC27 availability agrees across public surfaces', async () => {
    const home = await read('index.html');
    const facts = await read('public/llms.txt');
    assert.match(facts, /Latest release: 27\.0\.6, announced November 8, 2026/);
    assert.match(home, /27\.0\.6 is live/);
    assert.match(home, /href="\/whats-new\.html#v2706"/);
    assert.match(facts, /https:\/\/fcclubs\.app\/whats-new\.html#v2706/);
    assert.doesNotMatch(facts, /Upcoming update|not yet released/i);
    const hero = home.match(/<header class="hero">[\s\S]*?<\/header>/)?.[0];
    assert.ok(hero, 'homepage has a release hero');
    assert.doesNotMatch(hero, /FC26 live updates are paused/);
    assert.doesNotMatch(home, /class="service-notice"/);
    for (const page of ['whats-new.html', 'status.html']) {
        const html = await read(page);
        assert.match(html, /Available on the App Store and Google Play/);
        assert.match(html, /27\.0\.6 is live/);
        assert.doesNotMatch(html, /submitted for review/i);
        assert.doesNotMatch(html, /Android remains on version 1\.1\.9/);
        assert.match(html, /https:\/\/apps\.apple\.com\/app\/id6756238638/);
        assert.match(html, /https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.berkaytutal\.fcclubsapp/);
        assert.doesNotMatch(html, /Coming to iOS|upcoming FC27-compatible|not yet available on the App Store/);
    }
});
