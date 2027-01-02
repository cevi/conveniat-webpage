# Changelog

## [1.89.0](https://github.com/cevi/conveniat-webpage/compare/v1.88.1...v1.89.0) (2027-01-02)


### Features

* **app:** Chats, Forum and Materialdepot ask guests to log in on their own page ([06e9497](https://github.com/cevi/conveniat-webpage/commit/06e949707d02f7ba77c19317a166f6769858e6c0)), refs [#3480](https://github.com/cevi/conveniat-webpage/issues/3480)
* **app:** the menu has a login for guests ([0d34def](https://github.com/cevi/conveniat-webpage/commit/0d34def188f0275652e2c889ec62332f166ef1f7)), refs [#3480](https://github.com/cevi/conveniat-webpage/issues/3480)
* **concepts:** switch between two versions of a concept ([e4e6af7](https://github.com/cevi/conveniat-webpage/commit/e4e6af7d0359dcc8e1c37726775860cc72765b11))


### Bug Fixes

* **app:** the offline download asks again when a request fails ([cdf9efe](https://github.com/cevi/conveniat-webpage/commit/cdf9efe8f6f5a84508040eefbebd467508e35057))
* **concepts:** a page that has variants can not become one ([ee58d58](https://github.com/cevi/conveniat-webpage/commit/ee58d5826531a17c1524794882658a520ed5cfc3))
* **forum:** a reported comment leaves "Zu tun" when its author deletes it ([f803eec](https://github.com/cevi/conveniat-webpage/commit/f803eecb2ed4663c0a12065822003a18b89c81a7))


### Performance

* **app:** phones no longer download the admin panel for offline use ([e624cd6](https://github.com/cevi/conveniat-webpage/commit/e624cd603fd96a6ee748f61ed33d1522611bfb81))

## [1.88.1](https://github.com/cevi/conveniat-webpage/compare/v1.88.0...v1.88.1) (2027-01-02)


### Bug Fixes

* **chat:** a live reply counts once in its thread ([2c60fea](https://github.com/cevi/conveniat-webpage/commit/2c60feafd8a0cd41935ba93d5040ac727738001d))
* **chat:** closing an alert twice leaves one line, and a failed change leaves none ([bc5959a](https://github.com/cevi/conveniat-webpage/commit/bc5959a5c5eedc04ed9b75c92e9178a5aec4b0e7))
* **chat:** scrolling back no longer skips messages ([ce65dc7](https://github.com/cevi/conveniat-webpage/commit/ce65dc749e0d4e41a937536b0f4ce24f038ea091))
* **concepts:** comments on earlier pictures stay inside the page ([4cea3d0](https://github.com/cevi/conveniat-webpage/commit/4cea3d0f88c9e705580317e63f94ebac005ef6e5))
* **emergency:** the alarm slider stands on an opaque bar ([7a8c7b1](https://github.com/cevi/conveniat-webpage/commit/7a8c7b1f8c0bfb92ba9f345c981695da2ae35797))
* **footer:** tab labels stay on one line on the phone ([148dc51](https://github.com/cevi/conveniat-webpage/commit/148dc51e0ce98700db8940fe4ea0221cc0ecbec0))
* **header:** stop the menu icon touching the page title ([b80f3aa](https://github.com/cevi/conveniat-webpage/commit/b80f3aa60a551f86b855a384ed988ebafe4ad922))


### Performance

* **chat:** a reaction no longer reloads every open chat ([561b0b2](https://github.com/cevi/conveniat-webpage/commit/561b0b266706f98414e20dfb20cef604fd89c8dc))

## [1.88.0](https://github.com/cevi/conveniat-webpage/compare/v1.87.0...v1.88.0) (2027-01-02)


### Features

* **onboarding:** Home reminds people to turn on push until it is on ([7a4cec7](https://github.com/cevi/conveniat-webpage/commit/7a4cec77c74a0c597ac71817d4007e1a9edf41e2))


### Bug Fixes

* **admin:** the timeline block is no longer called "Timeline Entry" ([82b730b](https://github.com/cevi/conveniat-webpage/commit/82b730b4053919eb344eea0b188af1385d1692fd)), refs [#630](https://github.com/cevi/conveniat-webpage/issues/630)
* **admin:** the timeline element of an accordion is called Zeitstrahl-Element ([8d36672](https://github.com/cevi/conveniat-webpage/commit/8d36672cb0e558e422dd1bf8fdb87e7970459a6f))
* **app:** a refused request shows its message at once ([03fcb56](https://github.com/cevi/conveniat-webpage/commit/03fcb560f02b2cf1f92267c2e39c26e0744c1a4d)), refs [#2183](https://github.com/cevi/conveniat-webpage/issues/2183)
* **app:** an expired session is noticed on the first refused call ([7e4d58e](https://github.com/cevi/conveniat-webpage/commit/7e4d58effc667ebf351a28fd9ba41341dd20cab6))
* **cache:** a flush still counts when the clock of its process runs behind ([8fe122e](https://github.com/cevi/conveniat-webpage/commit/8fe122e87143a1f0f12d18c951510d0b003a3a05))
* **chat:** a failed request no longer keeps the changes it made before the error ([5fd5706](https://github.com/cevi/conveniat-webpage/commit/5fd570668bdc686a1581b5545d6034eb9284ee3d)), refs [#3457](https://github.com/cevi/conveniat-webpage/issues/3457)
* **cms:** the published filter no longer compares the whole status object ([9112728](https://github.com/cevi/conveniat-webpage/commit/9112728dd839f27629958881ec40837faa219ef7)), refs [#2149](https://github.com/cevi/conveniat-webpage/issues/2149)
* **cms:** the server starts again when MongoDB keeps a profile of its queries ([893bf18](https://github.com/cevi/conveniat-webpage/commit/893bf18da27ee9617981ece63edca9795f960e21))
* **redis:** the page cache can no longer fill the Redis of sessions and locks ([53929bb](https://github.com/cevi/conveniat-webpage/commit/53929bb7bfd8fd5385ff73328fcbaefc1c122cee))
* **website:** call-to-action buttons are plain links ([ddb3ebe](https://github.com/cevi/conveniat-webpage/commit/ddb3ebe1844ad0d7c67c8cb6705a83ebb94cdeec)), refs [#2203](https://github.com/cevi/conveniat-webpage/issues/2203)

## [1.87.0](https://github.com/cevi/conveniat-webpage/compare/v1.86.0...v1.87.0) (2027-01-02)


### Features

* **admin:** the access overview links to its guide ([03ab12c](https://github.com/cevi/conveniat-webpage/commit/03ab12c8313547a2c49155cb09c764da9cb0ecca))
* **app:** Home says when the programme starts, and the section can be hidden ([3c4b2c6](https://github.com/cevi/conveniat-webpage/commit/3c4b2c6a1c79a146c4abcf2047e8d4119d61dfce))
* **app:** the app menu has groups that editors arrange, with language and search on top ([23c376a](https://github.com/cevi/conveniat-webpage/commit/23c376af3c2e6180ef41e4c4f5515de0ceb2c68d)), refs [#3475](https://github.com/cevi/conveniat-webpage/issues/3475)
* **onboarding:** the login step says that only logged-in people get warnings ([0430e16](https://github.com/cevi/conveniat-webpage/commit/0430e161e66afa95ff9491a070dcaed16d51f49b))


### Bug Fixes

* **app:** an unknown address in the app shows the app's 404 page ([81d2d9b](https://github.com/cevi/conveniat-webpage/commit/81d2d9b1950cde8923102ed61edba887871b1554))
* **app:** every screen has one name in the menu, the title and the tab ([9110b90](https://github.com/cevi/conveniat-webpage/commit/9110b900f127e3011aeea0db87ba06ea2a55160f))
* **auth:** the Hof dashboard and the depot open without the admin login again ([104b235](https://github.com/cevi/conveniat-webpage/commit/104b235a92ebe90b270c1b5e877bd2cd2759277a))
* **auth:** the Hof dashboard says when only the admin login is missing ([7eb9e60](https://github.com/cevi/conveniat-webpage/commit/7eb9e60b7f29fe0d5d52b121a094b1ac04fb19cf))
* **forum:** keep an unsent post when the app closes or reloads ([7c2df60](https://github.com/cevi/conveniat-webpage/commit/7c2df60dbffbd2c4746d88afcec213428cb41c28)), refs [#3466](https://github.com/cevi/conveniat-webpage/issues/3466)
* **onboarding:** name the step dots and make them easy to tap ([9a95f54](https://github.com/cevi/conveniat-webpage/commit/9a95f5462efc2a4f8f2a59c5090da941a6231049)), refs [#3473](https://github.com/cevi/conveniat-webpage/issues/3473)
* **tracing:** traces, logs and metrics name the release under the standard keys ([6e129f3](https://github.com/cevi/conveniat-webpage/commit/6e129f3f654eded2a52e7b95b6b6b9a013744e6a))

## [1.86.0](https://github.com/cevi/conveniat-webpage/compare/v1.85.1...v1.86.0) (2027-01-02)


### Features

* **concepts:** share a concept page with the Ressort Logistik ([05ae35b](https://github.com/cevi/conveniat-webpage/commit/05ae35b0bd890dd3140faedf9c16e32a6a97cd2c))
* **schedule:** share a programme block with a QR code ([8aee4c8](https://github.com/cevi/conveniat-webpage/commit/8aee4c84418d6f413ccb1a6143c22e2b8f66b727))

## [1.85.1](https://github.com/cevi/conveniat-webpage/compare/v1.85.0...v1.85.1) (2027-01-01)


### Bug Fixes

* **admin:** the list of admin logins no longer has the tab title "Nicht gefunden" ([b1b6d71](https://github.com/cevi/conveniat-webpage/commit/b1b6d718fe0fbd4e264218cb4502fe7c9d9f9f4a))
* **cms:** a new replica announces its build before its first save ([5e44dbc](https://github.com/cevi/conveniat-webpage/commit/5e44dbcd2e5dab987d7857fec1947fd7e1aa1480))
* **cms:** a save during a rollout keeps the new fields ([77786c4](https://github.com/cevi/conveniat-webpage/commit/77786c4495b30f33385807ae7da533e1be52e108))
* **offline:** the download in the onboarding updates the saved programme ([7e0662e](https://github.com/cevi/conveniat-webpage/commit/7e0662e8120105a2225c5dd0dd1955d496b3fece)), refs [#3341](https://github.com/cevi/conveniat-webpage/issues/3341)
* **website:** hero image is sharp on tablets ([93e4edf](https://github.com/cevi/conveniat-webpage/commit/93e4edfaabebda86340422fe703890ccc7de58ef))


### Performance

* **website:** hero image on content pages appears sooner ([fe16b2e](https://github.com/cevi/conveniat-webpage/commit/fe16b2ef389111eadfcafdee483fd5afbb21d4de))

## [1.85.0](https://github.com/cevi/conveniat-webpage/compare/v1.84.0...v1.85.0) (2027-01-01)


### Features

* **admin:** the admin login is a button in the header instead of a second row ([0f5d77b](https://github.com/cevi/conveniat-webpage/commit/0f5d77b8a93aa5241e054647caba346051363b69))
* **admin:** the page that refuses access names the account and offers another login ([7c33d12](https://github.com/cevi/conveniat-webpage/commit/7c33d12df1b9c3c2dc9e1fba37589e491919a3ff))
* **auth:** a full admin can block a person from the app ([cd4cfc7](https://github.com/cevi/conveniat-webpage/commit/cd4cfc7f355a078110f105402c143fa6b1cac8e5)), refs [#1239](https://github.com/cevi/conveniat-webpage/issues/1239)


### Bug Fixes

* **admin:** call it «Admin-Login», as «Sitzung» reads like a meeting ([0c3ee6f](https://github.com/cevi/conveniat-webpage/commit/0c3ee6fc3463416d0b0e2e18f4d433aae0e51cd4))
* **admin:** call the login of the admin panel «Admin-Sitzung», and say what it asks for ([787f78e](https://github.com/cevi/conveniat-webpage/commit/787f78e76501245510d4e8a4aa96027b6cc440bd))
* **admin:** call the login of the admin panel a session, and say what it asks for ([257d3e1](https://github.com/cevi/conveniat-webpage/commit/257d3e179e018901fc04c27589ad7a8d0cb58a26))
* **admin:** call the login of the admin panel Admin-Login ([e976a47](https://github.com/cevi/conveniat-webpage/commit/e976a4706ec28864d0a3e45a3d45b878e0cbf8ef))
* **auth:** a logout always clears this person's data from the phone ([4a73e5c](https://github.com/cevi/conveniat-webpage/commit/4a73e5c46d2a763b4be589d8241dbf146332f67d))
* **auth:** an id in capitals does not get past the checks of a merge ([beef135](https://github.com/cevi/conveniat-webpage/commit/beef13539abdb48a3b0f5e3e930ce90a9da099b4))
* **auth:** close the gaps the reviews of the block found ([00c9187](https://github.com/cevi/conveniat-webpage/commit/00c9187ab72e09aa7af0815fca89d0fdebeb4116))
* **auth:** the page about a new login has a way back into the app ([ff3c3db](https://github.com/cevi/conveniat-webpage/commit/ff3c3db17e06bcaeb6ef0e0d73dd24162745ccbf))
* **billing:** a payment whose bills could not be updated can be saved again ([8b25f66](https://github.com/cevi/conveniat-webpage/commit/8b25f668478bd1495203d1c70f3053b2c9b4fd3c)), refs [#2152](https://github.com/cevi/conveniat-webpage/issues/2152)
* **cms:** Payload says openly that it has no transactions ([704ba2d](https://github.com/cevi/conveniat-webpage/commit/704ba2d0f80997e383d2bfe9ad0634be5727df83))
* **emergency:** the chat of an emergency stays open while messaging is off ([51d7f47](https://github.com/cevi/conveniat-webpage/commit/51d7f47cd1869d03cd74e6e7879202ec8879e38e))
* **forms:** a form reopens with its answers, not just on its step ([0180122](https://github.com/cevi/conveniat-webpage/commit/0180122c11d95c9ce3f2618608e507c26c7a3b9f)), refs [#3310](https://github.com/cevi/conveniat-webpage/issues/3310)
* **forms:** the approval mail goes out when the form also sent a confirmation ([9b84b56](https://github.com/cevi/conveniat-webpage/commit/9b84b5600e87e8cc6c6b2b3dfe3abc0c8bcd78d9))
* **hof-dashboard:** switching the dashboard off no longer opens the files of the Höfe ([dc201a9](https://github.com/cevi/conveniat-webpage/commit/dc201a998c00fd919170fa912f53a068c87129f3))
* **offline:** an update takes over only with its pages and scripts complete ([ee4acb2](https://github.com/cevi/conveniat-webpage/commit/ee4acb2aefd6cd6ee104a2f6c975590452a5c3f3)), refs [#2188](https://github.com/cevi/conveniat-webpage/issues/2188)
* **seo:** a page never shows the language links of another page ([cebce00](https://github.com/cevi/conveniat-webpage/commit/cebce0003a87f950572b413fc1913935515fb356)), refs [#2382](https://github.com/cevi/conveniat-webpage/issues/2382)
* **ui:** menus highlight the entry you are on, dead colour classes are gone ([6382cab](https://github.com/cevi/conveniat-webpage/commit/6382cab9eb55da6775ac6273242b15c3bc8de8b5)), refs [#2195](https://github.com/cevi/conveniat-webpage/issues/2195)
* **visit-day:** a registration that fails leaves no bill behind ([63aeacf](https://github.com/cevi/conveniat-webpage/commit/63aeacff797cd84ec604cfceff0599000c5cb228))

## [1.84.0](https://github.com/cevi/conveniat-webpage/compare/v1.83.0...v1.84.0) (2027-01-01)


### Features

* **admin:** feature flags get a page of their own, with what the server runs with ([d6ee7c4](https://github.com/cevi/conveniat-webpage/commit/d6ee7c4d82adb31e24c75a802accd6d3ceb122fc))
* **admin:** the Cevi.DB session page shows whether the session works ([ba3f852](https://github.com/cevi/conveniat-webpage/commit/ba3f852c1acc1d3676f25f8c89ef057a7cccecae))
* **admin:** the feature flag page shows the length of admin mode ([a457e43](https://github.com/cevi/conveniat-webpage/commit/a457e4317b7c0b24ca9b1b83437b9e833ddc9b2b))
* **app:** pin more pages to the desktop rail, the Einsatzzentrale by default ([40818d7](https://github.com/cevi/conveniat-webpage/commit/40818d7fc78b34dbf1db55acef08d5fdd9a78fe1))
* **app:** save the emergency numbers with one tap in the iPhone app ([cad22ed](https://github.com/cevi/conveniat-webpage/commit/cad22ed206e1ed8ca67b9300d654fd26434fd588))
* **app:** the number of the Einsatzzentrale is part of the build ([6b1a80c](https://github.com/cevi/conveniat-webpage/commit/6b1a80cda7d8d96d666c158d3f5ef5cdc5adf1a9))
* **auth:** a list of open admin sessions, each with an end button ([0eb8c4b](https://github.com/cevi/conveniat-webpage/commit/0eb8c4bbbf42afaecfa625db5dbe5e98bcd343ed))
* **auth:** a session from the app is watched when it first opens /admin ([6a3b3ce](https://github.com/cevi/conveniat-webpage/commit/6a3b3ce29d973f25795150d199b76625ca12c79f))
* **auth:** admin mode, a server-side session for the admin panel ([f3d621e](https://github.com/cevi/conveniat-webpage/commit/f3d621e4254e6172235a3924177333f99ef9a813))
* **auth:** admin rights only in admin mode, a separate login that ends after 8 hours ([73a940f](https://github.com/cevi/conveniat-webpage/commit/73a940f33f1cb31d3c532205b879350b06159238))
* **auth:** every login of somebody who may open /admin is watched ([d6584b8](https://github.com/cevi/conveniat-webpage/commit/d6584b838bea424ea525900a2e1e0622e63299b8))
* **auth:** logins are in the audit log, and admins hear of a new device ([ef6f117](https://github.com/cevi/conveniat-webpage/commit/ef6f117a4b5e6ae2322fdbbb9b8e64865d7d0973))
* **auth:** only logins into the admin panel are watched ([511806f](https://github.com/cevi/conveniat-webpage/commit/511806faddfcb58ad9083ea1b5acfba4d0934211))
* **auth:** the audit log keeps the IP address of a login ([11a0d25](https://github.com/cevi/conveniat-webpage/commit/11a0d253c5fea859539c379216daeef91bb752f6))
* **auth:** the full IP address of a login stays 90 days, the network two years ([ad96282](https://github.com/cevi/conveniat-webpage/commit/ad96282561363489ef5b2f1b8c788e848d9fba96))
* **auth:** the login notice shows the IP address, the audit log keeps the user agent ([bc7c1ad](https://github.com/cevi/conveniat-webpage/commit/bc7c1ad94dc9359681acc30889a67c542f46e444))
* **cms:** editors can sort images into folders ([63627ef](https://github.com/cevi/conveniat-webpage/commit/63627ef1c711ded6c9f740cc1da306dec6e9b711)), refs [#1125](https://github.com/cevi/conveniat-webpage/issues/1125)
* **emergency:** Einsatzzentrale screen in the app replaces the admin alert view ([8ef6273](https://github.com/cevi/conveniat-webpage/commit/8ef6273cc36f00838fbe043db15b0986cbcef719))
* **emergency:** the Einsatzzentrale works in the app, pinned to the desktop rail ([dbd7f6a](https://github.com/cevi/conveniat-webpage/commit/dbd7f6ab2657e704ce86dcf1ae5201dea6369532))
* **schedule:** organisers change the place of their block, admins set its group chat ([0bebe30](https://github.com/cevi/conveniat-webpage/commit/0bebe30f45f48b9bbec92dbd88fa899b0beb0e9e))
* **schedule:** programme blocks show whether they are confirmed ([0a9267c](https://github.com/cevi/conveniat-webpage/commit/0a9267c61664c71063947d0f0f1422cabe1ac048))


### Bug Fixes

* **admin:** a log that never answers does not hold up the feature flag switches ([dcbfa6e](https://github.com/cevi/conveniat-webpage/commit/dcbfa6e15c0cfb647b80866712ffcc000daf101f))
* **admin:** say that Schichteinsätze can link to a hidden place ([946cfb9](https://github.com/cevi/conveniat-webpage/commit/946cfb9a61f53af40fb16b740b77ebdaec6d7ad8)), refs [#1245](https://github.com/cevi/conveniat-webpage/issues/1245)
* **app:** a failed page no longer replaces the saved copy ([c5f8317](https://github.com/cevi/conveniat-webpage/commit/c5f8317241f69fb5a2167d6554a6efaa2c7ba0f3))
* **app:** a short start after a release no longer breaks the next one offline ([3c2c4ee](https://github.com/cevi/conveniat-webpage/commit/3c2c4eeafc8e94168e1762f991c97ed7a08fcdc9)), refs [#3293](https://github.com/cevi/conveniat-webpage/issues/3293)
* **app:** message actions, contest photos and the preview badge work by keyboard ([a0b652e](https://github.com/cevi/conveniat-webpage/commit/a0b652e72be5f83226dd7c529216349f064f509c)), refs [#2200](https://github.com/cevi/conveniat-webpage/issues/2200)
* **app:** Notfall and the offline page show the camp's number without the offline download ([1adee84](https://github.com/cevi/conveniat-webpage/commit/1adee8402ba1e21b51b31b0e75c9fb913db3d1a0))
* **app:** Notfall opens offline without the offline download ([cea8039](https://github.com/cevi/conveniat-webpage/commit/cea80398e6a1f735e7d5f45be028491fec72dd60))
* **app:** the offline page looks like the app and calls the Einsatzzentrale ([b8ccfe0](https://github.com/cevi/conveniat-webpage/commit/b8ccfe08c9866f155f5f7debda9e43f14e75de8c))
* **auth:** a prefetch of /admin does not count as opening it ([82b5bf5](https://github.com/cevi/conveniat-webpage/commit/82b5bf54730798f14b4b6ca54254a42faee44152))
* **auth:** a slow or late refresh no longer ends the session as reused ([9bceb3b](https://github.com/cevi/conveniat-webpage/commit/9bceb3b0198ed16a58d737d4ef03902bf629b6ff))
* **auth:** close gaps from the second review of the login watch ([34f51cb](https://github.com/cevi/conveniat-webpage/commit/34f51cb1cae25f7bc6499087f38f5fac4d68d2ac))
* **auth:** close the gaps a review of the login watch found ([47b5b3f](https://github.com/cevi/conveniat-webpage/commit/47b5b3f168d1f1b221cc125104cf48edc824f1dd))
* **auth:** end every copy of a session whose refresh token was used up ([9e10891](https://github.com/cevi/conveniat-webpage/commit/9e1089141c895a5e5f18a9f2ee61685988c5d396))
* **auth:** refuse Payload requests from another origin ([21168b8](https://github.com/cevi/conveniat-webpage/commit/21168b8ede29ea51d5b0e056b81641a22afd432b))
* **auth:** tell a prefetch of /admin from a visit by what the browser sends ([5faeff3](https://github.com/cevi/conveniat-webpage/commit/5faeff3dde2c5cff5efd4f504a6f99e6cfd20f21))
* **auth:** the report page sends people to the App-Team ([2208515](https://github.com/cevi/conveniat-webpage/commit/2208515565dd4b5e29a1355eb55eff3ea14a4583))
* **billing:** cancel a bill only when Cevi.DB confirms the deregistration ([819f30d](https://github.com/cevi/conveniat-webpage/commit/819f30d0af0c156ad40fd47b3150eeb80285422e))
* **cevidb:** a slow Cevi.DB no longer ends the stored session ([a6b638c](https://github.com/cevi/conveniat-webpage/commit/a6b638c7d5e091f9a806c35bad2e7a613d9f1a46))
* **chat:** an overloaded database no longer signs people out ([9b05bc6](https://github.com/cevi/conveniat-webpage/commit/9b05bc6c39f5e18b5ab8ebab4217e4c00364c75e)), refs [#3366](https://github.com/cevi/conveniat-webpage/issues/3366)
* **emergency:** a slow CMS no longer holds up every other alarm ([7f1e557](https://github.com/cevi/conveniat-webpage/commit/7f1e5570e3023aa7e67abc130792168da46fe551))
* **emergency:** an interrupted alarm slide no longer lets the next tap raise an alarm ([a39af5d](https://github.com/cevi/conveniat-webpage/commit/a39af5dd9940b57ec1ea59b7cbdba3bd82ba77c1)), refs [#3322](https://github.com/cevi/conveniat-webpage/issues/3322)
* **emergency:** count other news on back, silence the open alert's push, resend only unsent text ([6fb46d6](https://github.com/cevi/conveniat-webpage/commit/6fb46d666af3d2d94c1545c022d7994b35e86f23))
* **forms:** a dropdown in an accordion is no longer cut off at its edge ([fe4d4cc](https://github.com/cevi/conveniat-webpage/commit/fe4d4cc649a0dc45c0ea87a5dca37e47ea022ba0))
* **forms:** autosave waits a second after the last change, like pages ([11c15eb](https://github.com/cevi/conveniat-webpage/commit/11c15eb2134d877ff8a46bd228ab728f27e2e1f8)), refs [#2148](https://github.com/cevi/conveniat-webpage/issues/2148)
* **forum:** a question opens again when its marked answer is deleted ([289f5cc](https://github.com/cevi/conveniat-webpage/commit/289f5cc4f1701ca360ca576c280c4ad108645d84)), refs [#3314](https://github.com/cevi/conveniat-webpage/issues/3314)
* **infra:** Swarm no longer kills a replica that is only busy ([d6b6850](https://github.com/cevi/conveniat-webpage/commit/d6b68503f57c0249be4e3421aa3f5a3717ba75a6))
* **push:** a failed logout keeps the push notifications on ([c2ac5e1](https://github.com/cevi/conveniat-webpage/commit/c2ac5e18987dee3e00f7cc3842ff6920ddbb6543)), refs [#2936](https://github.com/cevi/conveniat-webpage/issues/2936)
* **schedule:** enrolling again after a lost answer counts as enrolled ([074c0ac](https://github.com/cevi/conveniat-webpage/commit/074c0acc56ac8f452e731081348224e3d9873067)), refs [#3295](https://github.com/cevi/conveniat-webpage/issues/3295)
* **schedule:** enrolling no longer waits on the CMS for everybody ([d177954](https://github.com/cevi/conveniat-webpage/commit/d177954aac1f9ed9dbcdd2d52a26669e62cdc379)), refs [#774](https://github.com/cevi/conveniat-webpage/issues/774)
* **search:** a draft no longer removes a live page from the search ([ac131a3](https://github.com/cevi/conveniat-webpage/commit/ac131a3259e7fac0bb9b4f92d83da575a4df6170)), refs [#2148](https://github.com/cevi/conveniat-webpage/issues/2148)
* **search:** moving a page to the trash no longer fails ([acde808](https://github.com/cevi/conveniat-webpage/commit/acde8086c1ed554f24feec0accff09eb4fd67175))
* **seed:** the local demo data is created to the end ([8919c0c](https://github.com/cevi/conveniat-webpage/commit/8919c0ce48ebee44926f8e5d293871c840ec6fbc))
* **trpc:** refuse mutations from another origin ([3c21d27](https://github.com/cevi/conveniat-webpage/commit/3c21d270f7cc5c66d365af851291d11eabbcf41e))
* **website:** a page that fails to load no longer says 404 ([c24d6b9](https://github.com/cevi/conveniat-webpage/commit/c24d6b957d61ababc31ea3ddc33af2bbcc039e60))
* **website:** keep the header when the database is down ([973c2f9](https://github.com/cevi/conveniat-webpage/commit/973c2f9b511e0b0bf5e8d8e83d353f51eae4e5a3))
* **website:** report a footer that fails in the browser ([aa01e94](https://github.com/cevi/conveniat-webpage/commit/aa01e94bde33cc755189c048a92fe0cf29550615))
* **website:** switching the contact page to German no longer shows a 404 ([a7add56](https://github.com/cevi/conveniat-webpage/commit/a7add566b19887c6470033fb8e390ba36bb94b14)), refs [#3356](https://github.com/cevi/conveniat-webpage/issues/3356)
* **wristbands:** say clearly that NFC is off, and keep the band sheet still ([66658e1](https://github.com/cevi/conveniat-webpage/commit/66658e19fa97151fec648b2ecf67a7b20029ce91))


### Performance

* a first visit loads the page once in Chrome ([cbe5045](https://github.com/cevi/conveniat-webpage/commit/cbe504521e7bb980c1a4230f37e89012220cd5ff)), refs [#3352](https://github.com/cevi/conveniat-webpage/issues/3352)
* **admin:** the first visit to the admin panel loads once in Chrome ([3b2c169](https://github.com/cevi/conveniat-webpage/commit/3b2c16957473390fe480f1d52b852d05e886fb4d))

## [1.83.0](https://github.com/cevi/conveniat-webpage/compare/v1.82.1...v1.83.0) (2026-12-30)


### Features

* **admin:** the enrolled people of a shift are easier to manage ([a14cea5](https://github.com/cevi/conveniat-webpage/commit/a14cea5130ef7a9f0799757fcd7f9f702fce4ccb))


### Bug Fixes

* **deps:** patch the open security advisories ([2da2c99](https://github.com/cevi/conveniat-webpage/commit/2da2c995684579880c93c746046ce6422a3866f8))

## [1.82.1](https://github.com/cevi/conveniat-webpage/compare/v1.82.0...v1.82.1) (2026-12-30)


### Bug Fixes

* **chat:** workshop, shift and alert chats show who wrote a message ([2295610](https://github.com/cevi/conveniat-webpage/commit/2295610c0feac05c0fbf03ab4a6566c58e69a3b9)), refs [#3313](https://github.com/cevi/conveniat-webpage/issues/3313)
* **emergency:** an alert no longer wakes the full admins ([312a571](https://github.com/cevi/conveniat-webpage/commit/312a571f15caea9af13875290938bae0e731b929))

## [1.82.0](https://github.com/cevi/conveniat-webpage/compare/v1.81.0...v1.82.0) (2026-12-30)


### Features

* **announcements:** point to a post in the forum ([5f9f127](https://github.com/cevi/conveniat-webpage/commit/5f9f1271fff8b26e66a086950333cce4eae92b33))
* **chat:** a photo shows a blurred preview while it loads ([705eed9](https://github.com/cevi/conveniat-webpage/commit/705eed9095e3b139f13e0441d3bd515518c4aa6b))
* **chat:** map cards show the places around the linked one ([486f477](https://github.com/cevi/conveniat-webpage/commit/486f477bafbb637a1d6fbd242fe8b053c445c24b)), refs [#668](https://github.com/cevi/conveniat-webpage/issues/668)
* **concepts:** copy a link that opens the page at a comment ([fb3ad41](https://github.com/cevi/conveniat-webpage/commit/fb3ad41b531bfad01c8f5f64d116eaef801b9266))
* **concepts:** share a concept page with the Ressort International ([69ebbb1](https://github.com/cevi/conveniat-webpage/commit/69ebbb13d51aacc3478e99bd2c212a3521fe9993))
* **concepts:** the page's buttons stay in reach while reading ([4f18671](https://github.com/cevi/conveniat-webpage/commit/4f186713e7599a720a02ea9276577ccd9f0eadda))
* **helper-shifts:** AVPs see what their Hof still owes and whom to ask ([a0d878a](https://github.com/cevi/conveniat-webpage/commit/a0d878aa7adcba16b37f6eb236c843cff15fde55))
* **hof-dashboard:** the summary of a form shows at a glance how far the Höfe are ([de052a9](https://github.com/cevi/conveniat-webpage/commit/de052a9ddeea064156867ce5989d09969bf352cf))
* **map:** report a problem at a place by tapping what is wrong ([77b4d9b](https://github.com/cevi/conveniat-webpage/commit/77b4d9b6cc339b0534175ab9905c7ff40f25d00c))
* **map:** the camp map is a WMS whose places can be clicked ([047bb18](https://github.com/cevi/conveniat-webpage/commit/047bb18a9dd5cb5ea4e763f3590411072a4351aa))
* **map:** the names on the camp map tiles are larger ([e4232af](https://github.com/cevi/conveniat-webpage/commit/e4232afcaff04a58a4ce09f160781aa6615173a5))
* **map:** the search lists places while typing and the map stays still ([df9485f](https://github.com/cevi/conveniat-webpage/commit/df9485f1624b7281319782a9ee703e0d46cb7919))
* **mcp:** the key form explains Claude, ChatGPT and Gemini and shows example prompts ([d54e68d](https://github.com/cevi/conveniat-webpage/commit/d54e68d6d2b6fef5d73bedc77bdb16fcc963417f))
* **schedule:** ask while saving whether people hear about a moved start ([fcdfa01](https://github.com/cevi/conveniat-webpage/commit/fcdfa01aeae773db5abbfce9bab6d52805af1cde))
* **schedule:** cancel a block or Schichteinsatz instead of deleting it ([e7ec46f](https://github.com/cevi/conveniat-webpage/commit/e7ec46f7228d67add1f2f762f8709d7bcfd7a00b))
* **schedule:** offline, the programme says how old it is ([ea35455](https://github.com/cevi/conveniat-webpage/commit/ea35455ec263c9a39a14715d54180665438d8b21))


### Bug Fixes

* **announcements:** a phone link keeps its number in the chat ([633039a](https://github.com/cevi/conveniat-webpage/commit/633039af93798452110d1bf16774c9efecc30c97))
* **app:** an offline download cut short is finished by the next starts ([65c603a](https://github.com/cevi/conveniat-webpage/commit/65c603aa2668a0bc4ff426746a8dc0cb7d0e5ded))
* **app:** photos keep their space while loading and can be retried when they fail ([a260523](https://github.com/cevi/conveniat-webpage/commit/a260523c23fe056ff0fae8ceed3aac7249f7e669))
* **app:** programme opens offline without the offline download ([f024a5b](https://github.com/cevi/conveniat-webpage/commit/f024a5b4ee938b5bc8f28ddbb74180c4d8866edb))
* **app:** saved pages follow a switch of the language ([180eee1](https://github.com/cevi/conveniat-webpage/commit/180eee15f088676fe034d32c9d276a5c3e3e0365))
* **chat:** a card stands below the bubble, not framed inside it ([b0f77d2](https://github.com/cevi/conveniat-webpage/commit/b0f77d29d8b781917843339e39c25f817c05f09d))
* **chat:** a quote is a line with a name, not a box with a raw address ([0ea1f35](https://github.com/cevi/conveniat-webpage/commit/0ea1f359501ca6d1907f7c5cb271cd84e6b969f6))
* **chat:** the small photo of a quote shows no broken image when it fails ([98d0484](https://github.com/cevi/conveniat-webpage/commit/98d0484f6823c2dd3fafe9de25fdf65ab6ea61ea))
* **cms:** a block without a material list can be deleted ([4fe27cf](https://github.com/cevi/conveniat-webpage/commit/4fe27cf38dd468760441da8dd82eb3e723a7a237))
* **concepts:** a paused animation stays on the frame it shows ([5440a13](https://github.com/cevi/conveniat-webpage/commit/5440a1342e21134393c988568b98fca4541122c0))
* **concepts:** number the questions of a page in their order, without gaps ([eb2f1b0](https://github.com/cevi/conveniat-webpage/commit/eb2f1b06205842a5f17df4888fbca0010cb5c3dc))
* **forms:** a link hands on nothing but the address of its target ([80645dd](https://github.com/cevi/conveniat-webpage/commit/80645ddd1ac20e7f8955cbed06edd2c60183f59f))
* **forms:** form mails go out in the language of the person ([3fb927e](https://github.com/cevi/conveniat-webpage/commit/3fb927e72414536da22fc37777cfeef332577d13))
* **forms:** links in a form open their page instead of the homepage ([34cca0e](https://github.com/cevi/conveniat-webpage/commit/34cca0ebacd9f4019d2c9e17f0a8feddf1290929))
* **map:** a link to a place opens it, and back leaves the map in one step ([4cd2b00](https://github.com/cevi/conveniat-webpage/commit/4cd2b007967f93cb1824eaf4a4aad4d78f8b28e6))
* **map:** a report at another place starts empty, and sending one never disturbs the next ([dd04237](https://github.com/cevi/conveniat-webpage/commit/dd04237e304ccda6f8a711d517cf50e77616833c))
* **map:** no holes and larger names in the camp map on map.geo.admin.ch ([d3957f8](https://github.com/cevi/conveniat-webpage/commit/d3957f8e24551127356cefba59c09b49d763365a))
* **map:** the camp map tiles have no holes when the font server stalls ([c61b923](https://github.com/cevi/conveniat-webpage/commit/c61b9236d60260006e1fd72111bffb533882a55b))
* **map:** the font server is not asked again right after it refused ([966624f](https://github.com/cevi/conveniat-webpage/commit/966624f84fb07fdde72de6937d4814f54d025d0c))
* **map:** the private message to a Kernteam keeps its distance from the problems above ([3996ed5](https://github.com/cevi/conveniat-webpage/commit/3996ed5c6cbf9d516af95c453cb7d8367e75810b))
* **onboarding:** the offline download is offered on a slow connection too ([3da7bd2](https://github.com/cevi/conveniat-webpage/commit/3da7bd200aa362fc88240862830201b18afda71b))
* **schedule:** a block's empty list shows the German one ([4559fdb](https://github.com/cevi/conveniat-webpage/commit/4559fdb5203db5f6d395d5fbc71b197c6cf616c5))
* **schedule:** a cancelled block looks cancelled on its page, and counts no hours for organisers ([55f1c66](https://github.com/cevi/conveniat-webpage/commit/55f1c66f74e4454a453155d38bacaf282eae4462))
* **schedule:** a workshop says offline why nobody can enrol ([da589fb](https://github.com/cevi/conveniat-webpage/commit/da589fbf2b0ef943bf7abae5a6f3b521431d91ef))
* **schedule:** an open block stays on the slot it chose when the list changes ([d72ed0a](https://github.com/cevi/conveniat-webpage/commit/d72ed0ae84acaee27c19b4231a0e887b7e39cd18))
* **schedule:** an open block that was deleted says so ([fb55421](https://github.com/cevi/conveniat-webpage/commit/fb554216247a51b2e39b13c55c88ca161835d774))
* **schedule:** keep a reminder that is switched without a connection ([265ed95](https://github.com/cevi/conveniat-webpage/commit/265ed95f3eb886980d45ae0e5e3986e88e3fb02f))
* **schedule:** Leitende have the notes of every block offline ([28aeb92](https://github.com/cevi/conveniat-webpage/commit/28aeb9220d654b6fc8b4748079dd6832b221b089))
* **schedule:** the page of a block takes its cancellation from the copy saved last ([4027d3e](https://github.com/cevi/conveniat-webpage/commit/4027d3e43a9b42093f6b098be24e547ecc93aaaf))

## [1.81.0](https://github.com/cevi/conveniat-webpage/compare/v1.80.0...v1.81.0) (2026-12-30)


### Features

* **announcements:** an announcement can point to a target in the app ([bf30462](https://github.com/cevi/conveniat-webpage/commit/bf30462c10990f3cddddbcbc128c951670c04a1d))
* **chat:** a link to a programme block or a shift shows as a card ([59a3cbf](https://github.com/cevi/conveniat-webpage/commit/59a3cbf9d14e12706f1412ad21e8aabecde0d8e0))
* **chat:** a shared location opens on the map of the app ([488b135](https://github.com/cevi/conveniat-webpage/commit/488b1352354e82f2bcdf34e55a7eca8c8f0897d8))
* **concepts:** draw a flow whose every box and arrow can be commented on ([2d8b649](https://github.com/cevi/conveniat-webpage/commit/2d8b649d655e3d6ea272b4ca0ca67aba669888db))
* **forms:** ask for a phone number with its country code ([69466a0](https://github.com/cevi/conveniat-webpage/commit/69466a06c1358e3b4d0aff8db380babf5c960252)), refs [#3073](https://github.com/cevi/conveniat-webpage/issues/3073)
* **map:** offer the places of the camp map as a WMTS ([448c845](https://github.com/cevi/conveniat-webpage/commit/448c845a65564f8fe9cc7bac198f4ab44ed23b94))
* **onboarding:** save the number of the psychological help as a second contact ([e8978a5](https://github.com/cevi/conveniat-webpage/commit/e8978a5508aa127bec60b3c32f5cb828d8ae3e3d))


### Bug Fixes

* **announcements:** internal links stay links in the push and the chat ([b5eb316](https://github.com/cevi/conveniat-webpage/commit/b5eb3167ad88a5ea21f1a0719e891dce8c7da23d))
* **app:** content missing in a language falls back to German ([f15cf66](https://github.com/cevi/conveniat-webpage/commit/f15cf665d59b82a025efaf784fd6d68276e4f9e2))
* **chat:** a request that never finishes no longer blocks the final flush ([eb6ed96](https://github.com/cevi/conveniat-webpage/commit/eb6ed9659df96ec9cfa106ccb850f6bf7a632d63))
* **chat:** drain before flushing and own the SIGTERM exit ([90986ec](https://github.com/cevi/conveniat-webpage/commit/90986ec6043bab3479709384ce351a5349d49243))
* **chat:** link cards of an announcement fall back to German like its text ([2a95f3f](https://github.com/cevi/conveniat-webpage/commit/2a95f3f36cb2269749880ab32fa44b20fddc7612))
* **concepts:** a long address in a caption stays under its picture ([506d1fb](https://github.com/cevi/conveniat-webpage/commit/506d1fb5e0b25712d04b87169f2e216a35dc6994))
* **concepts:** a slow save no longer overwrites newer text ([302fb08](https://github.com/cevi/conveniat-webpage/commit/302fb0876adb9c2f27dcb0aeed13621c3907a651))
* **map:** tiles of the camp map survive a change, a release and an outage ([0a4dd42](https://github.com/cevi/conveniat-webpage/commit/0a4dd42d800a824d31d0d72dcd8984f50be95d84))
* **menu:** a new instance shows the top navigation ([0d9ee83](https://github.com/cevi/conveniat-webpage/commit/0d9ee83bc38906edf7540b87aeca2a42b36cc8b4))
* **onboarding:** the app keeps the language of the phone when it is opened again ([9938c75](https://github.com/cevi/conveniat-webpage/commit/9938c7583f0ca1e933cb7d69c1c7e0f9cc875ab0))
* **schedule:** time conflict names the other block in the reader's language ([f7c41aa](https://github.com/cevi/conveniat-webpage/commit/f7c41aa73b402e60f7e8cf92d902d6d5c4b6dab0))


### Performance

* **chat:** drain SSE streams and flush telemetry on SIGTERM ([9a0c7d4](https://github.com/cevi/conveniat-webpage/commit/9a0c7d49bbf4b9fcdd0589f4658f879d901a3d11))
* **schedule:** enrolment updates only the chunk it changed ([288b86f](https://github.com/cevi/conveniat-webpage/commit/288b86ffc01a91e2d123bcf9c69d45f1cb6b38c2))

## [1.80.0](https://github.com/cevi/conveniat-webpage/compare/v1.79.0...v1.80.0) (2026-12-29)


### Features

* **announcements:** limit a push to Quartiere, Höfe or groups ([1c294d4](https://github.com/cevi/conveniat-webpage/commit/1c294d411769e52d8ac43c7c8915a889a1eb7c85))
* **concepts:** a picture of a concept page can be a link ([bed78c9](https://github.com/cevi/conveniat-webpage/commit/bed78c910791a69f0d3381a9e2a169ced6b4f2dd))
* **emergency:** ask for the emergency contact and a call-back number in the onboarding ([57f2c67](https://github.com/cevi/conveniat-webpage/commit/57f2c675259f95c174f3811a88ee8c4ed695824d))
* **emergency:** confirm an alarm with a push to whoever raised it ([f2b09eb](https://github.com/cevi/conveniat-webpage/commit/f2b09ebfdeec5fc125e34a6bc861d182a6724c0f))
* **emergency:** name the saved contact in the onboarding instead of a file ([5af5a37](https://github.com/cevi/conveniat-webpage/commit/5af5a37a3232c7e7a7589d0d68e06621d6b392bb))
* **emergency:** show who raised an alarm as a card in the chat of the case ([3322597](https://github.com/cevi/conveniat-webpage/commit/3322597984332c73073eedb97a2f947301c87a6a))
* **emergency:** take call-back numbers from any country ([3760da1](https://github.com/cevi/conveniat-webpage/commit/3760da1407e3b4164bcac4f7ba5a599325d3b00a))


### Bug Fixes

* **chat:** an announcement written only in German is no longer empty in French ([51a963a](https://github.com/cevi/conveniat-webpage/commit/51a963a10ce9594b95f91bcb17684c5a0223641d))
* **concepts:** the page around a concept is always in German ([36d92eb](https://github.com/cevi/conveniat-webpage/commit/36d92ebba91884848a924c4321c476b6cf0b09f5))
* **quartier:** the house of Quartier 7 is written Phönix ([1c8c5bc](https://github.com/cevi/conveniat-webpage/commit/1c8c5bcdd5c88d058011ab908da7c6de7ec67069))

## [1.79.0](https://github.com/cevi/conveniat-webpage/compare/v1.78.0...v1.79.0) (2026-12-29)


### Features

* **concepts:** the piket links to the guide for the emergency piket ([99e96da](https://github.com/cevi/conveniat-webpage/commit/99e96dadd5dcb555511453206c2c53583df24cbc))
* **emergency:** practise the alarm without alerting anyone ([b540e7a](https://github.com/cevi/conveniat-webpage/commit/b540e7adb6c8d41dc943f4d9362616580be946d4))
* **forum:** protocol page looks like the audit log ([f42d194](https://github.com/cevi/conveniat-webpage/commit/f42d1944cfecbf71e1087cf908840dffa2e7205c))
* **story:** versions, and publishing per language ([156f32e](https://github.com/cevi/conveniat-webpage/commit/156f32e8e206ed7d95703ada030beff7f030dd0e))


### Bug Fixes

* **admin:** a translated text waits as a draft until somebody publishes it ([5bfb6fb](https://github.com/cevi/conveniat-webpage/commit/5bfb6fb318dd07aef3d05f308e32d6d25041d70e))
* **admin:** publishing one language keeps the other languages' text on its row ([ffb0dea](https://github.com/cevi/conveniat-webpage/commit/ffb0dea30e19ef815faf55d968a10b0864c4025e))
* **billing:** link to the Cevi.DB session only for people who can open it ([c80d3e7](https://github.com/cevi/conveniat-webpage/commit/c80d3e7ebf9b9b36fcdc6928f97a03326d1e7600)), refs [#3197](https://github.com/cevi/conveniat-webpage/issues/3197)
* **mail:** mails sent by hand wait in the queue when the server's limit is reached ([ff7e54e](https://github.com/cevi/conveniat-webpage/commit/ff7e54ed8290b0dee9fa55e84b9bf3da66406e4b))
* **wristbands:** a closed band sheet opens again for the same band ([0e970a5](https://github.com/cevi/conveniat-webpage/commit/0e970a5927a64aee653d6d86539ecea3d51bc3e2))
* **wristbands:** tapping the band on screen again no longer leaves an empty page ([74673c1](https://github.com/cevi/conveniat-webpage/commit/74673c196b934a0ab008dec934d02a5c980ed10d))

## [1.78.0](https://github.com/cevi/conveniat-webpage/compare/v1.77.0...v1.78.0) (2026-12-29)


### Features

* **concepts:** categories, Quartiere and the camp map link to their guide ([14239f0](https://github.com/cevi/conveniat-webpage/commit/14239f0e57c0949745e28c76b1aea64b9f6df233))
* **concepts:** choose between the guides of an admin page ([6252391](https://github.com/cevi/conveniat-webpage/commit/625239151f1c9e71a72cc4f2ba92815faf105380))
* **concepts:** Forum-Protokoll links to its Anleitung ([66d1d26](https://github.com/cevi/conveniat-webpage/commit/66d1d26628fb2e17f92fc6ce567817d1aae8719a))
* **emergency:** sliding to raise the alarm also calls the Einsatzzentrale ([fb35f7e](https://github.com/cevi/conveniat-webpage/commit/fb35f7e09e0b7d44b07652fc881323dcea917b78))


### Bug Fixes

* **concepts:** the story pictures link to their guide too ([cddaad1](https://github.com/cevi/conveniat-webpage/commit/cddaad1f6b25202a71f9d89d90de4e3ce78bf802))
* **emergency:** no second call for whoever calls from the chat ([2ffada1](https://github.com/cevi/conveniat-webpage/commit/2ffada1f3ab5d4d4785b01e3ef4578c4ebe97b55))
* **emergency:** the alarm and the call get through on a weak network ([4369e7e](https://github.com/cevi/conveniat-webpage/commit/4369e7e2d15e883cba61260a9d7ef6633fdadc78))

## [1.77.0](https://github.com/cevi/conveniat-webpage/compare/v1.76.0...v1.77.0) (2026-12-29)


### Features

* **concepts:** admin pages link to their Anleitung ([8f866e4](https://github.com/cevi/conveniat-webpage/commit/8f866e4c00d3c180168ab3233012ce614be76c88))


### Bug Fixes

* **map:** first versions of places keep values the map no longer offers ([4269a3a](https://github.com/cevi/conveniat-webpage/commit/4269a3aff7ea224700365cfd2fcc6b83fcff56d8))

## [1.76.0](https://github.com/cevi/conveniat-webpage/compare/v1.75.0...v1.76.0) (2026-12-29)


### Features

* **audit-log:** one entry an hour for MCP requests without a valid key ([813e8d5](https://github.com/cevi/conveniat-webpage/commit/813e8d5fac6abd6fefb99bcb002fb0bb42661404))
* **audit-log:** record every request made with an MCP key ([b1c7cb0](https://github.com/cevi/conveniat-webpage/commit/b1c7cb01347ce59f3cd7d7caa1f2671f5b812adb))
* **concepts:** add a table of contents and links to single sections ([39f5758](https://github.com/cevi/conveniat-webpage/commit/39f57581211de8516cbdcb544a6476274dcbdbb6))
* **concepts:** show a source without an address as the same mark, without a link ([a6e83fc](https://github.com/cevi/conveniat-webpage/commit/a6e83fce2453c2e0a7855f2d216f39458a0bde34))
* **concepts:** show the history of a whole concept page on a timeline ([d5fdafc](https://github.com/cevi/conveniat-webpage/commit/d5fdafce8fbb367e1e9cd317996b589e113538cb))
* **concepts:** show the source of a statement as a link to its document ([5925b74](https://github.com/cevi/conveniat-webpage/commit/5925b74a964b9bd367178487d42be88284d663c3))
* **concepts:** show the source of a statement as a mark, with a link when it has one ([e45c0fd](https://github.com/cevi/conveniat-webpage/commit/e45c0fde9cece40d77f8f478aed09a560cc4450f))
* **login:** a login can last longer than 7 days, as set in Cevi.DB ([d4bab31](https://github.com/cevi/conveniat-webpage/commit/d4bab31addb6a55886278a421088e05ceb9e5914))


### Bug Fixes

* **concepts:** a comment stands beside the words it is about ([962f376](https://github.com/cevi/conveniat-webpage/commit/962f3764bc661992664f4c4b571b4123de458552))
* **concepts:** a comment stays clickable beside the next topic ([9a07c44](https://github.com/cevi/conveniat-webpage/commit/9a07c447d9734e1c605de655b66eabb97df91f4b))
* **concepts:** a settled comment is still found on a light picture ([83d11ed](https://github.com/cevi/conveniat-webpage/commit/83d11ed908c4104fee7e7c186886c7041afa948f))
* **concepts:** phone numbers can be tapped on a concept page ([1bfc62e](https://github.com/cevi/conveniat-webpage/commit/1bfc62e2ce96b5b695065d5b6bf7b0ca59ac73ed))
* **concepts:** settled comments step back behind the open ones ([8ea99ed](https://github.com/cevi/conveniat-webpage/commit/8ea99ed9185a7a3654eac8109a4bea46c3cef967))
* **concepts:** the page starts with the tasks, not with a note on how to use it ([82f33f4](https://github.com/cevi/conveniat-webpage/commit/82f33f4ce3b7dfed0c563481b00eaa20a03a6292))
* **concepts:** the PDF export asks in a window of its own ([5fdf0fc](https://github.com/cevi/conveniat-webpage/commit/5fdf0fc9363b4ad8c1c8c9e890787f14cefc917a))
* **concepts:** web addresses in comments and answers are links ([5bc30b1](https://github.com/cevi/conveniat-webpage/commit/5bc30b13233c438e045a3497641dec36c56a9162))
* **emergency:** the whole row of the Einsatzzentrale calls ([38eac27](https://github.com/cevi/conveniat-webpage/commit/38eac272338f653346d3e97562c26e2adcf794c3))
* **login:** the app login works when the browser has opened the website before ([19f5e7f](https://github.com/cevi/conveniat-webpage/commit/19f5e7fdb7ada2c73a7997b6f9c7f0c52d991dd5))
* **mcp:** nothing about a person can be read over MCP ([828c3e3](https://github.com/cevi/conveniat-webpage/commit/828c3e33414099e66883343d77ebbc55f5d4bd72))
* **story:** keep the story secret from the web core team in the admin panel ([092331f](https://github.com/cevi/conveniat-webpage/commit/092331fb50902a8251aba22fadd72619cdb5cb8a))
* **wristbands:** shorten the failure text of the iOS scan sheet ([d7f5de0](https://github.com/cevi/conveniat-webpage/commit/d7f5de0dc39c4a3671ab4a3d04ad8d4c7b105a2c))

## [1.75.0](https://github.com/cevi/conveniat-webpage/compare/v1.74.0...v1.75.0) (2026-12-28)


### Features

* **concepts:** readers comment on a passage of the text ([cb1f366](https://github.com/cevi/conveniat-webpage/commit/cb1f3660e34eed3f80fbd7c19be877761a3a1282))

## [1.74.0](https://github.com/cevi/conveniat-webpage/compare/v1.73.0...v1.74.0) (2026-12-28)


### Features

* **concepts:** a Ressort reads its concept page, answers, comments on pictures and ticks tasks ([6393f83](https://github.com/cevi/conveniat-webpage/commit/6393f83fbf676b2b0757a3cd61fa1ed7e149e28a))
* **concepts:** concept pages the Ressorts read, answer and edit together ([f980850](https://github.com/cevi/conveniat-webpage/commit/f980850fb52224a9abf9a73b1fa590902f5cb598))
* **concepts:** everybody edits the text of a concept page together, on a white sheet with the notes beside it ([d47b8f5](https://github.com/cevi/conveniat-webpage/commit/d47b8f5f5fd508ec189c2b2a2d7a628abd2f1566))
* **concepts:** server side, PDF export, MCP tools and admin panel of the concept pages ([d9cbd3a](https://github.com/cevi/conveniat-webpage/commit/d9cbd3a5f25a46b0c59cb24af49a84d3096eb025))
* **emergency:** the emergency page lists its cards in three sections ([506cb3e](https://github.com/cevi/conveniat-webpage/commit/506cb3eebf8ba5795a87866f127f1f7e049fb0f0))
* **mcp:** places on the camp map can be deleted, seen as a picture and restored ([8fa58f8](https://github.com/cevi/conveniat-webpage/commit/8fa58f8c2e56c60533541efe421c990a8e21b894))
* **mcp:** places on the camp map can be read and edited over MCP ([cc3b8cd](https://github.com/cevi/conveniat-webpage/commit/cc3b8cd310188a69d8d0c5c3db5716cd72e8381b))
* **mcp:** the picture of the camp map looks like the map in the app ([13701ec](https://github.com/cevi/conveniat-webpage/commit/13701ecaa36946a7dfa9de65e34b1255db2c180d))
* **mcp:** the Ressort Infrastruktur can edit the camp map with an MCP client ([c88bc89](https://github.com/cevi/conveniat-webpage/commit/c88bc89bd49e30ae4c7a86e7c8db83cda9125c60))
* **push:** people choose which kinds of push they get ([86f2973](https://github.com/cevi/conveniat-webpage/commit/86f29733d339f8c3efe49c84f45f4fc21bda4e6a))


### Bug Fixes

* **concepts:** plainer words on the page and in its introduction ([afdbb20](https://github.com/cevi/conveniat-webpage/commit/afdbb20da00852b6d0b95abfd08c64d1476518d9))
* **emergency:** PDFs and images of the emergency cards open without a connection ([e5dc6df](https://github.com/cevi/conveniat-webpage/commit/e5dc6dfb322077823aa72053578bac942c0df5ea))
* **emergency:** the Einsatzzentrale has the same name as in the camp's concepts ([cd05419](https://github.com/cevi/conveniat-webpage/commit/cd0541960639981ef5260b5a0f99441841e3a409))
* **helper-shifts:** help text no longer says a shift is in the leads' daily programme ([d9da029](https://github.com/cevi/conveniat-webpage/commit/d9da029fc3a7c96939d732bc6d5aad81481f2aee))

## [1.73.0](https://github.com/cevi/conveniat-webpage/compare/v1.72.3...v1.73.0) (2026-12-28)


### Features

* **admin:** a search field on the start page finds an entry by its name ([f0a3852](https://github.com/cevi/conveniat-webpage/commit/f0a3852fd1d8d5eeefde99628e1ab343c0598b44))
* **admin:** a search field on the start page finds an entry by its name ([9d3b916](https://github.com/cevi/conveniat-webpage/commit/9d3b916b26a90a8fdf7f39e6d023d818c7bf4e95))
* **admin:** an audit log says who changed rights, opened bills or saved content ([c6ac32c](https://github.com/cevi/conveniat-webpage/commit/c6ac32c4777c31872d91e14da8acde0dad75cbb2))
* **admin:** an audit log says who changed rights, opened bills or saved content ([4b25552](https://github.com/cevi/conveniat-webpage/commit/4b255525571d37811010357cf7ec8302c95ee974))
* **admin:** an audit log says who changed rights, opened bills or saved content ([468e034](https://github.com/cevi/conveniat-webpage/commit/468e034959d511000e0089a87962f8698b0e7235))
* **admin:** arrow keys and Enter move between the shift quotas ([0142ab8](https://github.com/cevi/conveniat-webpage/commit/0142ab817f0dc9b24d54387816d80d49e40b66d0))
* **admin:** editors can upload documents of up to 1 GB ([02db00d](https://github.com/cevi/conveniat-webpage/commit/02db00d0007b41b7f395db96659abd4255512e45))
* **admin:** editors can upload documents of up to 1 GB ([f79570d](https://github.com/cevi/conveniat-webpage/commit/f79570d037328bec5c46d5578bbbbf58dbdc5f3e))
* **admin:** forum rights of a person are one more area with links to change them ([d692158](https://github.com/cevi/conveniat-webpage/commit/d6921589fe778b8b394f7f13fedc94aada02af0c))
* **admin:** full admins change a right where the access overview shows it ([6d4a274](https://github.com/cevi/conveniat-webpage/commit/6d4a2744be095c7e58ce55eb678fbe7095091816))
* **admin:** full admins give Cevi.DB groups rights in the access overview ([38b29bf](https://github.com/cevi/conveniat-webpage/commit/38b29bf7e71436a9e22e6001365dab4c32804fd7))
* **admin:** full admins give Cevi.DB groups rights in the access overview ([561db05](https://github.com/cevi/conveniat-webpage/commit/561db05024c589508dcfad4de459cf93e6008854))
* **admin:** long explanations in the access overview are behind an info icon ([c5bf1b8](https://github.com/cevi/conveniat-webpage/commit/c5bf1b85882b228bdf6aa64dbd5c5704f9290c84))
* **admin:** one design for the admin pages, and forum rights link to where they change ([a740b15](https://github.com/cevi/conveniat-webpage/commit/a740b156be912c5e411b88cdca5215ab17fc1c03))
* **admin:** opening a private chat takes a reason and is in the audit log ([b115457](https://github.com/cevi/conveniat-webpage/commit/b1154571c7102c5169b86a260cf7ed4cdbc20ee6))
* **admin:** opening a private chat takes a reason and is in the audit log ([fd10061](https://github.com/cevi/conveniat-webpage/commit/fd100612c9cf6cf55d01c8138e4ba6a5cd8047e6))
* **admin:** rights follow the Cevi.DB groups every hour ([6a673b2](https://github.com/cevi/conveniat-webpage/commit/6a673b25b3c37f8069ec49a90555d65eb8cd60ce))
* **admin:** rights follow the Cevi.DB groups every hour ([ec24b8d](https://github.com/cevi/conveniat-webpage/commit/ec24b8dc5a181195be1bc1ccf87349ad6b60d3ce))
* **admin:** the access overview links a group as «Cevi.DB Gruppe 121» ([562645d](https://github.com/cevi/conveniat-webpage/commit/562645d52a361de32c3ca497c0c45ac53a5ae142))
* **admin:** the access overview shows areas as a table and a group as one panel ([42c6ebd](https://github.com/cevi/conveniat-webpage/commit/42c6ebddd36f7a169bbcff59bd55216e0a585311))
* **admin:** the access overview shows how many of a group have never logged in ([93a4d1e](https://github.com/cevi/conveniat-webpage/commit/93a4d1ed474fd973ec3464a6b478eba26f4a798f))
* **admin:** the access overview shows how many of a group have never logged in ([7900246](https://github.com/cevi/conveniat-webpage/commit/7900246e7c5e9553398e927bd08f73c83eaaa0e0))
* **admin:** the access overview shows which Cevi.DB group opens what ([e814d15](https://github.com/cevi/conveniat-webpage/commit/e814d156b81857ca3d4eac4319a686224a58bfd0))
* **admin:** the access overview shows which Cevi.DB group opens what ([a73e718](https://github.com/cevi/conveniat-webpage/commit/a73e71816f31f31c39cec368b8781ca7e09b3a2c))
* **admin:** the access overview shows which rights a role fixes and what each role opens ([4364457](https://github.com/cevi/conveniat-webpage/commit/4364457d779e698f889974c4735252e30a914b0e))
* **admin:** the access overview uses Payload's add and edit buttons ([7f64970](https://github.com/cevi/conveniat-webpage/commit/7f649704129e18d16fa3cd49f82fe2fc7a94f6ea))
* **admin:** the audit log follows the design of the admin pages ([cd31808](https://github.com/cevi/conveniat-webpage/commit/cd3180819c18a7467ec84401cbc086dda3d55bc3))
* **admin:** the audit log follows the design of the admin pages ([1251fc4](https://github.com/cevi/conveniat-webpage/commit/1251fc464da47bb86a96287a04df3711f37ef563))
* **admin:** the chat of an emergency alert can be enlarged like the map ([aa43943](https://github.com/cevi/conveniat-webpage/commit/aa43943df3865a036312a6f2df4b90aff6dfd2fc))
* **admin:** the emergency alerts show every open alert on one map ([50b01e1](https://github.com/cevi/conveniat-webpage/commit/50b01e136b7530ef3c9aacc923332ee2f01d6749))
* **admin:** the material setup page follows the admin design ([2995049](https://github.com/cevi/conveniat-webpage/commit/2995049bc98441061e667fe0d06f9e8c0021ab94))
* **admin:** the merge users page follows the design of the access overview ([#3053](https://github.com/cevi/conveniat-webpage/issues/3053)) ([a598ce6](https://github.com/cevi/conveniat-webpage/commit/a598ce68600b2e8de3d7356cabbc0ff66ec1f71d))
* **admin:** the Notfallzentrale handles alerts, the LVZ runs the forum, the Ressort Sicherheit writes the emergency cards ([51fab01](https://github.com/cevi/conveniat-webpage/commit/51fab01c915316b0a256c5d8ed370cb42968da36))
* **admin:** the Notfallzentrale handles alerts, the LVZ runs the forum, the Ressort Sicherheit writes the emergency cards ([54b118e](https://github.com/cevi/conveniat-webpage/commit/54b118e3ffa6435ede9ea3e2e1f5aa3bbc27e900))
* **admin:** the Ressort Sicherheit adds pictures and PDFs for its emergency cards ([6ed33c5](https://github.com/cevi/conveniat-webpage/commit/6ed33c51e2efd89dfbd376e8c321574bac712626))
* **admin:** the Ressort Sicherheit adds pictures and PDFs for its emergency cards ([5e6418b](https://github.com/cevi/conveniat-webpage/commit/5e6418bd39a3ffc783f7ac20dc53d931a8c06ea8))
* **admin:** the shift quotas page follows the admin design ([b4efb41](https://github.com/cevi/conveniat-webpage/commit/b4efb411c1f47b738c62315b723179122d4d81bb))
* **admin:** the start page of the admin panel follows the design language ([5fb9eab](https://github.com/cevi/conveniat-webpage/commit/5fb9eab46dd0f5fc6ef42880284bfdda5f217748))
* **admin:** the start page of the admin panel follows the design language ([6f5ce75](https://github.com/cevi/conveniat-webpage/commit/6f5ce75658b6ecbd096004f010ca70d20f52e60b))
* **admin:** the story board follows the design of the access overview ([4ce1f35](https://github.com/cevi/conveniat-webpage/commit/4ce1f353e6e62eb7f752d4f49027a8d6caa0f9af))
* **admin:** the version history is easier to scan and matches the access overview ([c7cd1ec](https://github.com/cevi/conveniat-webpage/commit/c7cd1ec0ea3a9c00c046736dbb946c2ca8a3cead))
* **admin:** the version pages are shorter and the comparison uses the full width ([c6e189f](https://github.com/cevi/conveniat-webpage/commit/c6e189fbbd78c64ad2e6cc317b9c044b57c044c8))
* **admin:** the version pages use the design of the access overview ([3349531](https://github.com/cevi/conveniat-webpage/commit/33495314cbd17ed50f0c2815d9f37f2ed262e027))
* **admin:** the Web-Team no longer plans the Schichteinsätze ([a4fa7fe](https://github.com/cevi/conveniat-webpage/commit/a4fa7fe6317096b7019f672a4034fc0a649aa35e))
* **admin:** the Web-Team no longer plans the Schichteinsätze ([2200f12](https://github.com/cevi/conveniat-webpage/commit/2200f12ae7661afb4582da333eac4cae99d7c432))
* **app:** the app starts with the saved dashboard at once ([3e2117d](https://github.com/cevi/conveniat-webpage/commit/3e2117dd5e48f3952ea19c286f6b39d4890afda4))
* **app:** the app starts with the saved dashboard at once ([80431f4](https://github.com/cevi/conveniat-webpage/commit/80431f490e159fa77a1899ffcaa3559728399efa))
* **auth:** every login button shows that it is connecting ([8a2005f](https://github.com/cevi/conveniat-webpage/commit/8a2005f087c24b86b51a018b2395e093186da085))
* **auth:** every login button shows that it is connecting ([7ae438b](https://github.com/cevi/conveniat-webpage/commit/7ae438bcfe0744c4cc18555db728e0f5aed007a9))
* **chat:** separate hide, leave and close-for-everyone across chat types ([221cf98](https://github.com/cevi/conveniat-webpage/commit/221cf98a1aa35704b0b052c7edde469c70cce17c))
* **chat:** separate hide, leave and close-for-everyone across chat types ([a83cfc8](https://github.com/cevi/conveniat-webpage/commit/a83cfc83aff9f26649540248f398aca72fbbcbfa))
* **chat:** show inline mini-map preview card for camp map links ([8a2cb2f](https://github.com/cevi/conveniat-webpage/commit/8a2cb2f75c449753fee66da985ca2edcedf36fcf))
* **chat:** the Helferpool can start a chat with everybody enrolled in a Schichteinsatz ([cbcd51d](https://github.com/cevi/conveniat-webpage/commit/cbcd51db3dc69b5925da726963e35310132dab51))
* **chat:** the Helferpool can start a chat with everybody enrolled in a Schichteinsatz ([2eb24f2](https://github.com/cevi/conveniat-webpage/commit/2eb24f21580bdbd590c0b5cce04e3538308d0cda))
* **map:** add category filter chips, description search and refined map controls ([097555e](https://github.com/cevi/conveniat-webpage/commit/097555e7aa246f691c66fa03f801fb0d5d175ba6))
* **map:** fit search, sheets, chips and notices of the map redesign together ([54d8c09](https://github.com/cevi/conveniat-webpage/commit/54d8c093b93977601be6f1f1c2319223b561d6ca))
* **map:** improve loading, offline bounds and GPS error states ([0185d3c](https://github.com/cevi/conveniat-webpage/commit/0185d3c7c5ca3215f6d96d088e2ad593726542c7))
* **map:** move forum reports to filter chip and long-press sheet ([a32144d](https://github.com/cevi/conveniat-webpage/commit/a32144dc5652990575c55a543cdf9453bcf1bcab))
* **map:** non-modal peek sheet and desktop side panel for place details ([244d7d0](https://github.com/cevi/conveniat-webpage/commit/244d7d05431abc1adb5c5f16e9281cc5da866c45))
* **map:** redesign camp map cartography, filters, sheets and mini maps ([be5e4ba](https://github.com/cevi/conveniat-webpage/commit/be5e4ba61fa67d5f486dc2e625b003b4892d7647))
* **map:** redesign cartography, pin tiers, Quartier colours and home marker ([798100b](https://github.com/cevi/conveniat-webpage/commit/798100ba1159fc4cb0d6d9c9ce7d344fafde0dfd))
* **onboarding:** Home reminds people without push that they miss emergency warnings ([dd40aec](https://github.com/cevi/conveniat-webpage/commit/dd40aecd541d0e2a5851dee50ec0f3e526c006e4))
* **onboarding:** Home reminds people without push that they miss emergency warnings ([b007f43](https://github.com/cevi/conveniat-webpage/commit/b007f43bc62813d9e66de88f18063575ff28ec15))
* **push:** keep phones with notifications off, skip them and say so ([e44140c](https://github.com/cevi/conveniat-webpage/commit/e44140cca4700430b7f70e97dec6d2c8990c750c))
* **push:** keep phones with notifications off, skip them and say so ([a79adf1](https://github.com/cevi/conveniat-webpage/commit/a79adf1e1fb69ddca610d9efdce3aa06325c1790)), refs [#3110](https://github.com/cevi/conveniat-webpage/issues/3110)
* **schedule:** add pull-to-refresh to the Programm page ([08d93d9](https://github.com/cevi/conveniat-webpage/commit/08d93d9b5448a0d3ff74fcf1959233b403f7072a))
* **schedule:** add pull-to-refresh to the Programm page ([fc34cf0](https://github.com/cevi/conveniat-webpage/commit/fc34cf029bb0599fd20c95d476da1d80c2a7fcbc))
* **security:** only our own pages can frame the site, plus basic security headers ([f62e79f](https://github.com/cevi/conveniat-webpage/commit/f62e79f6703363bcb22f02cf924b87bd16cf5a15))
* **security:** send basic browser security headers ([d05e25d](https://github.com/cevi/conveniat-webpage/commit/d05e25d1da533bca9161ed40d1d441c8b0d29d8a))


### Bug Fixes

* **admin:** "edit all" in a bulk upload no longer sends the files ([9e717d8](https://github.com/cevi/conveniat-webpage/commit/9e717d8dd66304c92e8a18f185cea2150d08ca30))
* **admin:** a role given or taken away in the access overview reaches its chats ([e995e12](https://github.com/cevi/conveniat-webpage/commit/e995e127c5baaa81d3acd971534fc5feee9a4f02))
* **admin:** close the gaps a review found in giving access rights ([411be95](https://github.com/cevi/conveniat-webpage/commit/411be9529b8a8fd43dcf61413825f5bb686456c2))
* **admin:** every editor sees names of users, only full admins the rest ([ea7308a](https://github.com/cevi/conveniat-webpage/commit/ea7308a566d361ec74e6a253abcc72d261f5597a))
* **admin:** every editor sees names of users, only full admins the rest ([5a90698](https://github.com/cevi/conveniat-webpage/commit/5a90698d7247f1ce732fda1a2debe99f42d11f26)), refs [#1119](https://github.com/cevi/conveniat-webpage/issues/1119)
* **admin:** every editor sees names of users, only full admins the rest ([49f16fd](https://github.com/cevi/conveniat-webpage/commit/49f16fddaf159b62bd9b82bf9bb2b6fed0157e30)), refs [#1119](https://github.com/cevi/conveniat-webpage/issues/1119)
* **admin:** every right given in the access overview is logged and mailed ([f92cedd](https://github.com/cevi/conveniat-webpage/commit/f92ceddd1a912921828bd4767bb683a3151f67c2))
* **admin:** large uploads warn in time and clean up completely ([8c889ff](https://github.com/cevi/conveniat-webpage/commit/8c889ffeab7a44c1b9c47d6b3fac904a1b4f743a))
* **admin:** the access overview names Cevi.DB groups nobody has logged in from ([98dcab6](https://github.com/cevi/conveniat-webpage/commit/98dcab6666bc1c5ff1a28425cdd0cd1e81dbbc00))
* **admin:** the forum protocol filters by whole days in winter too ([5c53649](https://github.com/cevi/conveniat-webpage/commit/5c53649c6b658dc0a71d3acc19c5037e1e575a07))
* **admin:** the forum protocol filters by whole days in winter too ([ffaedf7](https://github.com/cevi/conveniat-webpage/commit/ffaedf770bbea2bd80139c588ee4fb1b8f3ff374))
* **admin:** the info icon has no grey box in dark mode ([e735d58](https://github.com/cevi/conveniat-webpage/commit/e735d589a5763ed9e4534572dce24c77ae3ecec9))
* **admin:** the redirects are labelled in German and French ([9a2ea45](https://github.com/cevi/conveniat-webpage/commit/9a2ea452182cb92451c2b422b29769fdd7773542))
* **admin:** the redirects are labelled in German and French ([3dd0e5d](https://github.com/cevi/conveniat-webpage/commit/3dd0e5d6cfa039b34f02654b5802b821167b0163)), refs [#715](https://github.com/cevi/conveniat-webpage/issues/715)
* **admin:** whole emergency card is the link to the alerts ([6154684](https://github.com/cevi/conveniat-webpage/commit/6154684db58ef8e2c23c1ff413540cf48b0ae139))
* **admin:** whole emergency card is the link to the alerts ([62e835c](https://github.com/cevi/conveniat-webpage/commit/62e835c6bb8cf862efa5c0c7f91fc27cf320fe62)), refs [#3074](https://github.com/cevi/conveniat-webpage/issues/3074)
* **analytics:** keep browser and extension noise out of PostHog ([dd971c2](https://github.com/cevi/conveniat-webpage/commit/dd971c27bddbc8f209da4bb5e95eb8fd0475bbdd))
* **analytics:** keep browser and extension noise out of PostHog ([6d64392](https://github.com/cevi/conveniat-webpage/commit/6d643928e647a275a83c717c593aee657b2c0e5b)), refs [#1834](https://github.com/cevi/conveniat-webpage/issues/1834)
* **app:** a failed offline download is not left marked as done by an earlier worker ([2ccc5b2](https://github.com/cevi/conveniat-webpage/commit/2ccc5b21ccfcba95b4bfbe001e8f2ad9aeee9881))
* **app:** a failed request no longer looks like missing content ([ae2fd74](https://github.com/cevi/conveniat-webpage/commit/ae2fd742378294e33fc985e3c2c2359cd9f8911b))
* **app:** a failed request no longer looks like missing content ([6baba67](https://github.com/cevi/conveniat-webpage/commit/6baba67ec3f281dd05212fc5650ec144f2b15f4a))
* **app:** an offline download always ends, also when its record cannot be changed ([a42d9cb](https://github.com/cevi/conveniat-webpage/commit/a42d9cba538b48ad43c2f14a9b5b24fc53a1697c))
* **app:** guests with notifications allowed stay in the app ([418a210](https://github.com/cevi/conveniat-webpage/commit/418a210a3300cf0d98cd2a89d09795974d9ab37f))
* **app:** guests with notifications allowed stay in the app ([f98e651](https://github.com/cevi/conveniat-webpage/commit/f98e651f879ab15e2e7601dab45e90b2cf788b23))
* **app:** no Cevi mark behind app pages opened in a browser ([0a1c657](https://github.com/cevi/conveniat-webpage/commit/0a1c6572d9135950da382a2b0b65c1fc6783e6d6))
* **app:** offline download fails when its data or scripts are missing ([85e5dde](https://github.com/cevi/conveniat-webpage/commit/85e5dde8c3e723f1cdb160933b401b5699a24484))
* **app:** offline download no longer reports success when it failed ([33219d6](https://github.com/cevi/conveniat-webpage/commit/33219d654457194540104bbfa26bd9bc425ab668))
* **app:** offline download notices missing scripts and a logout meanwhile ([bf4967f](https://github.com/cevi/conveniat-webpage/commit/bf4967f6c17830566d12f8659ac68bb31371b90f))
* **app:** the native push token waits for a session ([5203b36](https://github.com/cevi/conveniat-webpage/commit/5203b364195070a696bd8cab573bbebccfe09ec5))
* **app:** the native push token waits for a session ([784f707](https://github.com/cevi/conveniat-webpage/commit/784f707d859a152474c869cffd671551030d8a19)), refs [#2921](https://github.com/cevi/conveniat-webpage/issues/2921) [#3111](https://github.com/cevi/conveniat-webpage/issues/3111)
* **app:** the Programm and the material lists no longer freeze offline ([232c5b2](https://github.com/cevi/conveniat-webpage/commit/232c5b20ee576ae1fc89a3689e8a56fde707c7a2))
* **app:** the push switch takes guests straight to the Cevi.DB login ([4014792](https://github.com/cevi/conveniat-webpage/commit/4014792787bc1fe2520ee73ce2d916720d546736))
* **app:** the push switch takes guests straight to the Cevi.DB login ([92c89ae](https://github.com/cevi/conveniat-webpage/commit/92c89ae30379b84869766e4d66a6a9e494e7d57a))
* **auth:** a login survives a connection reset by Cevi.DB ([282e927](https://github.com/cevi/conveniat-webpage/commit/282e9276a79d94316c281cc633b089ef87172396))
* **auth:** a login survives a connection reset by Cevi.DB ([8d0e79b](https://github.com/cevi/conveniat-webpage/commit/8d0e79b7f94f456d5a21a95e397c614f106e89e2)), refs [#840](https://github.com/cevi/conveniat-webpage/issues/840)
* **auth:** a refresh keeps its new tokens when a refused profile is cut off ([464a603](https://github.com/cevi/conveniat-webpage/commit/464a6035e409395d17df10d7579e729bb2a11d0d))
* **billing:** a house number added later is recorded as a change ([f329cad](https://github.com/cevi/conveniat-webpage/commit/f329cada0a318cc5519467183b7b09fe4a9fb9ad))
* **billing:** bills take name and address from the synced participation ([48f969e](https://github.com/cevi/conveniat-webpage/commit/48f969ebc72da929547206a68d00f4a77ff16653))
* **cache:** a cache lookup no longer aborts the prerender ([57e7f3f](https://github.com/cevi/conveniat-webpage/commit/57e7f3f505ea3fd0441a87dbecc26b7f747f826c))
* **cache:** a cache lookup no longer aborts the prerender ([3502ed5](https://github.com/cevi/conveniat-webpage/commit/3502ed5de8bd560e7c10b9b083ac2a13feec157c))
* **cache:** a stalled event loop no longer reads as a Redis timeout ([e4345d9](https://github.com/cevi/conveniat-webpage/commit/e4345d9818416d9e4f95460b34875c63bb866478))
* **cache:** a stalled event loop no longer reads as a Redis timeout ([2a712e3](https://github.com/cevi/conveniat-webpage/commit/2a712e31d198000021a95db30817f6e8c60b6a31))
* **chat:** deleting an emergency chat only hides it for that person ([b355038](https://github.com/cevi/conveniat-webpage/commit/b355038337a0e5bfa412acab8e764e6a6bd01a1d))
* **chat:** deleting an emergency chat only hides it for that person ([df07b53](https://github.com/cevi/conveniat-webpage/commit/df07b5349db6f22b43ebc38014e3eeb25e99bfec)), refs [#2790](https://github.com/cevi/conveniat-webpage/issues/2790)
* **chat:** failed actions in the chat and the forum say so ([1ad34c9](https://github.com/cevi/conveniat-webpage/commit/1ad34c9862c9b5fc12322dcaa23fd85926c7d4fb))
* **chat:** failed actions in the chat and the forum say so ([21a1bb1](https://github.com/cevi/conveniat-webpage/commit/21a1bb16dfba9bba091586d51455ac221ba34056))
* **chat:** missed messages show right after the phone wakes ([b03abd1](https://github.com/cevi/conveniat-webpage/commit/b03abd11584f4a59282ece176bb6691224867af1))
* **chat:** missed messages show right after the phone wakes ([e775ab0](https://github.com/cevi/conveniat-webpage/commit/e775ab02b0014890b7b33ef33cf12c1c4747c0e3))
* **chat:** name every contact from the CMS, not just the first 1000 users ([26aef84](https://github.com/cevi/conveniat-webpage/commit/26aef84571a022528d56a9983e76762f61775d22))
* **chat:** name every contact from the CMS, not just the first 1000 users ([b64c686](https://github.com/cevi/conveniat-webpage/commit/b64c686dcb321fab1b956c8a51e1b9b4c13ad0aa)), refs [#2167](https://github.com/cevi/conveniat-webpage/issues/2167)
* **chat:** restore unloaded hidden chats on undo and refresh hidden view ([a4fb9f5](https://github.com/cevi/conveniat-webpage/commit/a4fb9f541c9c09505751abe1999245f0e1d86ad3))
* **dev:** health checks of the local containers no longer need curl ([d2ee61a](https://github.com/cevi/conveniat-webpage/commit/d2ee61a2a15e05e06a7f0735f7ae6eaf128c99dd))
* **dev:** local containers report healthy, so compose up --wait works ([38eba9f](https://github.com/cevi/conveniat-webpage/commit/38eba9fa49814eba1a0616ea9c455def29d4e138))
* **emergency:** alert each piket member in their own language ([d2a7621](https://github.com/cevi/conveniat-webpage/commit/d2a76216485177a708d0f08eb4acdf1231c1273d))
* **emergency:** alert each piket member in their own language ([a3106cb](https://github.com/cevi/conveniat-webpage/commit/a3106cb4a313b5ae2e4d170c37d855ec25c84190)), refs [#3107](https://github.com/cevi/conveniat-webpage/issues/3107)
* **emergency:** an alert reaches the Notfallzentrale while nobody is on piket ([01a54f1](https://github.com/cevi/conveniat-webpage/commit/01a54f13c43483358ae50ed5405f19d667e6c067))
* **emergency:** an alert reaches the Notfallzentrale while nobody is on piket ([d330f92](https://github.com/cevi/conveniat-webpage/commit/d330f92f95dc72c4765b201b48d30893dcf247a8))
* **forms:** the internal title of a form is the same in every language ([0c12031](https://github.com/cevi/conveniat-webpage/commit/0c1203137e0e5dc2396703ac85450c0aa4c4da78))
* **forms:** the internal title of a form is the same in every language ([9b15e72](https://github.com/cevi/conveniat-webpage/commit/9b15e72a10eade4a81af585c2a5419b2cffad289)), refs [#1146](https://github.com/cevi/conveniat-webpage/issues/1146)
* **forum:** a post that is still loading no longer says its chat is closed ([d644669](https://github.com/cevi/conveniat-webpage/commit/d644669efb7c3412ebd3fddcb0c1bc3591a9d9f7))
* **forum:** a post that is still loading no longer says its chat is closed ([ae5756d](https://github.com/cevi/conveniat-webpage/commit/ae5756d2b2181367fef344cb8827cbfa6510bd75))
* **image-upload:** say in the user's language why an image was refused ([b2f3008](https://github.com/cevi/conveniat-webpage/commit/b2f300836200ce7bb6233f7bb4953b57dac69713))
* **image-upload:** say in the user's language why an image was refused ([e662b72](https://github.com/cevi/conveniat-webpage/commit/e662b72944b30bc86ead3d59310ddb19b94e96bc))
* **image-upload:** say in the user's words that the upload is not open yet ([f1a4038](https://github.com/cevi/conveniat-webpage/commit/f1a403845499a821cd391ae2bc8e80ee375bdf61))
* **image-upload:** say in the user's words that the upload is not open yet ([6943c22](https://github.com/cevi/conveniat-webpage/commit/6943c22e64a277308ea791d4da2d014ea6056484))
* **jobs:** failed scheduled jobs keep their error record ([8215537](https://github.com/cevi/conveniat-webpage/commit/8215537ec2f260aebae305ee01944f60016a86ae))
* **jobs:** failed scheduled jobs keep their error record ([a3c9d56](https://github.com/cevi/conveniat-webpage/commit/a3c9d5626e002af867523fe3fe7e26ec77858e28))
* links no longer prefetch the same page in an endless loop ([b0a774c](https://github.com/cevi/conveniat-webpage/commit/b0a774caabe78bd0dc56b79ad3e7e335914fa162))
* links no longer prefetch the same page in an endless loop ([c0d8a41](https://github.com/cevi/conveniat-webpage/commit/c0d8a415cabaeea3b70e5a56e5d79e4a9a30fee3))
* **login:** a failed login keeps people in the app instead of the CMS login ([8899e8e](https://github.com/cevi/conveniat-webpage/commit/8899e8e1fa605e375d1a6e0dcad4f7ec4e1331c2))
* **login:** a failed login keeps people in the app instead of the CMS login ([f1f31a9](https://github.com/cevi/conveniat-webpage/commit/f1f31a9cc68db65f7a65d7b7dc5ad52697c8a11d))
* **login:** the login page is served in the visitor's language ([b47d376](https://github.com/cevi/conveniat-webpage/commit/b47d37652c0c8ec0f77749dd9dc257350a2fceff))
* **login:** the login page is served in the visitor's language ([18c2a29](https://github.com/cevi/conveniat-webpage/commit/18c2a2946cbdf48d47fb7e2b5cd4c15f9bf741c1)), refs [#3012](https://github.com/cevi/conveniat-webpage/issues/3012)
* **mail:** a form confirmation cut off by a restart still goes out ([7d8cd4c](https://github.com/cevi/conveniat-webpage/commit/7d8cd4c3eadc6038e1a2aa288ddb3708fbc5a485))
* **mail:** failed mails no longer log the recipient's address ([5354ac3](https://github.com/cevi/conveniat-webpage/commit/5354ac3851c9211b8c63c5b8f171085af073f8e0))
* **mail:** failed mails no longer log the recipient's address ([e2f1cc2](https://github.com/cevi/conveniat-webpage/commit/e2f1cc2723954698b7c34303ee11fd21630f4d51))
* **mail:** keep a form mail's attachments until its row says it was sent ([3a68eac](https://github.com/cevi/conveniat-webpage/commit/3a68eac8cc34dd02755ca730a17eb317b4d9121e))
* **mail:** keep same-named attachments apart and claim a form mail before sending it ([759bbb4](https://github.com/cevi/conveniat-webpage/commit/759bbb4a81c21f9dbe07b49de3af77b15e8edd63))
* **mail:** logs of failed mails carry their ids as fields ([ea1e23c](https://github.com/cevi/conveniat-webpage/commit/ea1e23cb2ee86deee0237c71731fc149988f2ab0))
* **mail:** queue form mails again when their send was cut off ([8ece282](https://github.com/cevi/conveniat-webpage/commit/8ece28211d402ecb9c19ae04b10fc7eedcb328c2)), refs [#2153](https://github.com/cevi/conveniat-webpage/issues/2153)
* **mail:** the queue also keeps attachments until the row says the mail was sent ([2b5096d](https://github.com/cevi/conveniat-webpage/commit/2b5096dff966b25aacf419e991c37e6cdf6a304c))
* **map:** images of a place no longer leave an empty space while loading or offline ([4721cfb](https://github.com/cevi/conveniat-webpage/commit/4721cfb25300e66e4fbc3ced27265a4faa3cde4b))
* **map:** images of a place show a placeholder while loading and an icon when missing ([6fac549](https://github.com/cevi/conveniat-webpage/commit/6fac5496ced406ad9e0c72d2506668edf01701fe)), refs [#711](https://github.com/cevi/conveniat-webpage/issues/711)
* **map:** long press keeps its sheet, and sheets, signs and chips fit the screen ([fa9bcd8](https://github.com/cevi/conveniat-webpage/commit/fa9bcd8fee57159a8f4935ddb951907c8f1e613d))
* **map:** names, chips and pins stay readable on the overview and over a sheet ([196ddf3](https://github.com/cevi/conveniat-webpage/commit/196ddf3692c3a519983af50374e69ee4b84a4d30))
* **map:** show only the linked place on mini maps in camp style ([cddb95f](https://github.com/cevi/conveniat-webpage/commit/cddb95fd0604b704cf048786b9c9e107f38ce3b5))
* **material:** the inventory and the catalogue never freeze while loading ([3c5b676](https://github.com/cevi/conveniat-webpage/commit/3c5b6769dc8fca2ea823f1bc4a9abb93932a27f4))
* **menu:** language switcher dropdown opens above the main menu ([3d63757](https://github.com/cevi/conveniat-webpage/commit/3d63757624cacd2e2772bd43b0d00eb732ae726a)), refs [#3071](https://github.com/cevi/conveniat-webpage/issues/3071)
* **nginx:** expire stale image cache on 403 and keep 303 redirects uncached ([f57e765](https://github.com/cevi/conveniat-webpage/commit/f57e765a11bf19cc74ba23e7b3ace3bcbf1af79e))
* **nginx:** expire stale image cache on 403 and keep 303 redirects uncached ([c709e98](https://github.com/cevi/conveniat-webpage/commit/c709e98acb0f2bd8684704abc9025c667f022003))
* **push:** a tapped push no longer reloads the page in development ([2f9ad6b](https://github.com/cevi/conveniat-webpage/commit/2f9ad6b54dfce781e4b1f36aafa4e682aeee976b))
* **push:** a tapped push no longer reloads the page in development ([37fcbc6](https://github.com/cevi/conveniat-webpage/commit/37fcbc679ddd5f852523525e5db94becb5623a6c))
* **push:** let the Android app report a chat it draws in the background as delivered ([7250364](https://github.com/cevi/conveniat-webpage/commit/72503642681bf98d57cf97d7dc5415dd27493ecf))
* **push:** let the Android app report a chat it draws in the background as delivered ([21fedfa](https://github.com/cevi/conveniat-webpage/commit/21fedfa8f23b26ebf5d63dc599e1b909b178ab12)), refs [#3109](https://github.com/cevi/conveniat-webpage/issues/3109)
* **push:** no "Notification is not defined" warning on every load in the app ([b211de7](https://github.com/cevi/conveniat-webpage/commit/b211de7bc48bc902c27020a89b2429dfdcb292d5))
* **push:** no "Notification is not defined" warning on every load in the app ([474137c](https://github.com/cevi/conveniat-webpage/commit/474137ca34b3605d61fa29042094c228bdd2d402)), refs [#3108](https://github.com/cevi/conveniat-webpage/issues/3108)
* **push:** prune native subscriptions only on a dead-token error code ([ee1f70b](https://github.com/cevi/conveniat-webpage/commit/ee1f70b89825c890fff20d27e6183a03bb55bdb6))
* **push:** prune native subscriptions only on a dead-token error code ([bbe3ec7](https://github.com/cevi/conveniat-webpage/commit/bbe3ec7f9ce4b70e97e2cdb093de41e655a6d038)), refs [#3106](https://github.com/cevi/conveniat-webpage/issues/3106)
* **push:** settings no longer reload into an old notification ([dfbce86](https://github.com/cevi/conveniat-webpage/commit/dfbce8668a63f68efb235de25a5e58e1110818f9))
* **push:** the text about blocked notifications wraps evenly ([8948f95](https://github.com/cevi/conveniat-webpage/commit/8948f9591bdb526f583321d210bab045a060aa4b))
* **push:** the text about blocked notifications wraps evenly ([9f44512](https://github.com/cevi/conveniat-webpage/commit/9f445125246f2d0c0937071c74abfba43894b4f7))
* **pwa:** iOS Home-Screen hint and konekta-safe names in the offline fallback ([cc5aaa6](https://github.com/cevi/conveniat-webpage/commit/cc5aaa6f963edcd3feee3641a3ce0b97ebf35947))
* **pwa:** maskable icons and real screenshot sizes in the manifest ([5d50ae4](https://github.com/cevi/conveniat-webpage/commit/5d50ae434c690f925d568883de723b8b824b2faa))
* **pwa:** maskable icons, real screenshot sizes and iOS install guidance ([e4459a4](https://github.com/cevi/conveniat-webpage/commit/e4459a4dc9e75198a1c0dd381ebe931dcba595ef))
* **redis:** give up on a stalled Redis in 1 s instead of hanging ([cbea767](https://github.com/cevi/conveniat-webpage/commit/cbea767ecfd936b622e299579025374793fda806))
* **redis:** give up on a stalled Redis in 1 s instead of hanging ([2f64a20](https://github.com/cevi/conveniat-webpage/commit/2f64a2015b8331d30182ccc1e9ecfa1d3ce3a457))
* **schedule:** nobody enrols in a Schichteinsatz or block that is over ([75aae48](https://github.com/cevi/conveniat-webpage/commit/75aae48208d7bc828bb94aa5a718b8609911e2ff))
* **schedule:** nobody enrols in a Schichteinsatz or block that is over ([20e131d](https://github.com/cevi/conveniat-webpage/commit/20e131d8f6b563f73e67d55a77627840b07f2fc0)), refs [#1631](https://github.com/cevi/conveniat-webpage/issues/1631)
* **schedule:** the Programm opens offline when only a block was saved ([164422d](https://github.com/cevi/conveniat-webpage/commit/164422dbad74adc09ad98af0fd783395e32c97f3))
* **sw:** a release no longer downloads unchanged static files again ([44081a3](https://github.com/cevi/conveniat-webpage/commit/44081a3362f144895dd6cd216ff2d684e9c8075c))
* **sw:** a release no longer downloads unchanged static files again ([9683b3d](https://github.com/cevi/conveniat-webpage/commit/9683b3db7e5c86f06a2ea55825c2821c810e7d71))
* **sw:** answer saved map tiles from the cache while online ([9b6a305](https://github.com/cevi/conveniat-webpage/commit/9b6a3056752b6c48f96d83c40670a3a604b0dd36))
* **sw:** answer saved map tiles from the cache while online ([a122e46](https://github.com/cevi/conveniat-webpage/commit/a122e4632aca0cff4e0f3af71e3b851a86cbd42e))
* **sw:** complete offline map tile grids for conveniat27 and konekta ([77e7edf](https://github.com/cevi/conveniat-webpage/commit/77e7edfd9d0768818d0a72b6778ea9a1c6f53ff2))
* **uploads:** a file is served only by the collection it belongs to ([3961499](https://github.com/cevi/conveniat-webpage/commit/39614995f84f876b4659b49a490388ef832989a2))
* **uploads:** a file is served only by the collection it belongs to ([feabe87](https://github.com/cevi/conveniat-webpage/commit/feabe872ef3c684b2582f338611a05ef19b14dfd))
* **uploads:** route import and export files through S3 ([a63a427](https://github.com/cevi/conveniat-webpage/commit/a63a42785c241b91a6aa0fec6d173f3169f0f47c))
* **uploads:** route import and export files through S3 ([ed31ca0](https://github.com/cevi/conveniat-webpage/commit/ed31ca07be6ca824c1b58f2ed490da089d78cc72))
* **uploads:** the service worker no longer cuts off a photo that waits for its turn ([8dea97f](https://github.com/cevi/conveniat-webpage/commit/8dea97fe74544b72fefa620d4dd9398056ee6c48))


### Performance

* **chat:** a push refetches only what the stream did not deliver ([6008c39](https://github.com/cevi/conveniat-webpage/commit/6008c397ed795663413dfa35978548f495d6e176))
* **chat:** chat details send a summary instead of every member row ([4a50c0a](https://github.com/cevi/conveniat-webpage/commit/4a50c0a1ee8aa3f8a96d359b245c4835ef9a9d71))
* **chat:** chat details send a summary instead of every member row ([130b14a](https://github.com/cevi/conveniat-webpage/commit/130b14a11e5ca6ce4fb59fd6022da8d0b9ad33a4))
* **chat:** chat list reads one last message per chat ([16e67f5](https://github.com/cevi/conveniat-webpage/commit/16e67f501c6c2d6fa715385aa38e51000746c842)), refs [#2791](https://github.com/cevi/conveniat-webpage/issues/2791)
* **chat:** chat list, push refresh and resync efficiency ([9143e29](https://github.com/cevi/conveniat-webpage/commit/9143e29f2b8eb92c3e1273872a26d31c40aa2cc1))
* **chat:** drain SSE streams and flush telemetry on SIGTERM ([47e26b4](https://github.com/cevi/conveniat-webpage/commit/47e26b436d9119ce79328338689ec5f81ca20c19))
* **chat:** drain SSE streams and flush telemetry on SIGTERM ([053b47d](https://github.com/cevi/conveniat-webpage/commit/053b47d806019d0773e0638e54cae8b43378b4e8)), refs [#2794](https://github.com/cevi/conveniat-webpage/issues/2794) [#2218](https://github.com/cevi/conveniat-webpage/issues/2218)
* **chat:** resync chats after a delivery gap from the cached cursors ([f73fed0](https://github.com/cevi/conveniat-webpage/commit/f73fed0de728ed918012440e63982bd9715d1332))
* **chat:** resync chats after a delivery gap from the cached cursors ([a639124](https://github.com/cevi/conveniat-webpage/commit/a6391249db25dd533642496bc6ce749c983931a9))
* **chat:** wake refetches at once, gap refetches spread wider ([bf38ea0](https://github.com/cevi/conveniat-webpage/commit/bf38ea0148281d5a87c2fea1c61b44a494305a37))
* **mcp:** MCP calls no longer freeze the server for up to a second ([34ec402](https://github.com/cevi/conveniat-webpage/commit/34ec40280f23a91e154ed0052644f9bd8dae9500))
* **mcp:** MCP calls no longer freeze the server for up to a second ([ce75c55](https://github.com/cevi/conveniat-webpage/commit/ce75c5596efb1742db97a9006b5d1e095dc898b3))
* **payload:** index the fields the Hof and form queries filter on ([45c7207](https://github.com/cevi/conveniat-webpage/commit/45c72070f9311f1a1ea5d5446ee31501a2e2f31d))
* **payload:** index the fields the Hof and form queries filter on ([e6215c4](https://github.com/cevi/conveniat-webpage/commit/e6215c49e3e5d0c7444cdf57808d8323cdf88411)), refs [#2155](https://github.com/cevi/conveniat-webpage/issues/2155)
* **schedule:** cache the user-independent course statuses ([f3341bf](https://github.com/cevi/conveniat-webpage/commit/f3341bf7c05e39d8b314389da56ea283400e626a))
* **uploads:** a replica processes at most two submitted images at a time ([68e189e](https://github.com/cevi/conveniat-webpage/commit/68e189ef01a606404145608418f3a64aca89552d)), refs [#806](https://github.com/cevi/conveniat-webpage/issues/806)
* **uploads:** many image uploads at once no longer fill the server's memory ([5daeb50](https://github.com/cevi/conveniat-webpage/commit/5daeb50164c70edcadcb6aa0e0ca44866f35c37e))
* **visit-day:** count the taken places in the database ([99761eb](https://github.com/cevi/conveniat-webpage/commit/99761ebb69934737e0be4fce5d8150eba81d9a71))
* **visit-day:** count the taken places in the database ([fb0f5a2](https://github.com/cevi/conveniat-webpage/commit/fb0f5a2ec9db57e98fff1ab858ceaf33d7bf9a92))

## [1.72.3](https://github.com/cevi/conveniat-webpage/compare/v1.72.2...v1.72.3) (2026-12-27)


### Bug Fixes

* **app:** back after logout no longer shows the signed-out session ([d2e1af2](https://github.com/cevi/conveniat-webpage/commit/d2e1af2d7adf41935eaebb64ff5b66caaa8568d9))
* **app:** back after logout no longer shows the signed-out session ([c1f697b](https://github.com/cevi/conveniat-webpage/commit/c1f697bacb3a0d990e1a3301c0b3686e86149bb0)), refs [#2533](https://github.com/cevi/conveniat-webpage/issues/2533)
* **nginx:** access-controlled uploads are no longer cached for everyone ([eb8b2c9](https://github.com/cevi/conveniat-webpage/commit/eb8b2c9f5b75b19874c5bbf61ef29d4bd94ae5b5))
* open PostHog issues of December ([08127ee](https://github.com/cevi/conveniat-webpage/commit/08127ee6d5547efe584f5c81291192abd5fdc888))
* **posthog:** drop the theme callback an Android in-app browser evaluates ([3197968](https://github.com/cevi/conveniat-webpage/commit/3197968c5ddfa8f07bbc7d07f749d1c2fdc7d2c3))
* **proxy:** reject page posts with a malformed next-action header ([2116d47](https://github.com/cevi/conveniat-webpage/commit/2116d475db20c490048eff73e814c41c9e486cf0))
* **qr-scanner:** closing the scanner while the camera starts throws no AbortError ([54b4c14](https://github.com/cevi/conveniat-webpage/commit/54b4c149dff8b752a933100497cf977cc9c2920d))
* **schedule:** load all entries with pagination off instead of limit 99_999 ([7f568fc](https://github.com/cevi/conveniat-webpage/commit/7f568fc5394bbb75cc1081ef96a4c39b81e81760))
* **schedule:** load all entries with pagination off instead of limit 99_999 ([15d647c](https://github.com/cevi/conveniat-webpage/commit/15d647c551c301cd7e8151c8b49095682098ea47)), refs [#2548](https://github.com/cevi/conveniat-webpage/issues/2548)
* **schedule:** Programm opens on the camp's today after midnight ([9b39528](https://github.com/cevi/conveniat-webpage/commit/9b3952822c78ac5d516d8a11a5a8c70100016415))
* **schedule:** Programm opens on the camp's today after midnight ([7910767](https://github.com/cevi/conveniat-webpage/commit/7910767d9509ac5935b4d5a004e8ec511a416d2d)), refs [#1632](https://github.com/cevi/conveniat-webpage/issues/1632)
* **wristbands:** iOS scan sheet in the page's language ([9916f58](https://github.com/cevi/conveniat-webpage/commit/9916f58fd3a0ed708eb3d44f13d3ef330129ba1d))
* **wristbands:** iOS scan sheet in the page's language ([a67568f](https://github.com/cevi/conveniat-webpage/commit/a67568f2c5d16ae3e3a954f6d10e2f6deb675f4a)), refs [#2801](https://github.com/cevi/conveniat-webpage/issues/2801)


### Performance

* **sitemap:** read the pages in one query instead of three more per page ([3db34f6](https://github.com/cevi/conveniat-webpage/commit/3db34f6cdb7e05e5e232450c65230e291da07b7f))
* **sitemap:** read the pages in one query instead of three more per page ([ff68972](https://github.com/cevi/conveniat-webpage/commit/ff6897202b8bcd3c083a169b6362243fb335a2c1)), refs [#2145](https://github.com/cevi/conveniat-webpage/issues/2145)

## [1.72.2](https://github.com/cevi/conveniat-webpage/compare/v1.72.1...v1.72.2) (2026-12-20)


### Bug Fixes

* **app:** offline banner says "Du bist offline" ([7e6212b](https://github.com/cevi/conveniat-webpage/commit/7e6212b3d857b929638065f7e9bd258fda7f5103))
* **chat:** offline screen says "Vous êtes hors ligne" ([1f71ecc](https://github.com/cevi/conveniat-webpage/commit/1f71ecc1573774510e35a9e86614bbbc1cdcb6c2))
* **chat:** offline screen says "Vous êtes hors ligne" ([f5dfc29](https://github.com/cevi/conveniat-webpage/commit/f5dfc29b88348808b8f1d7ce7291520fbd669e0e))
* **deps:** node-pop3 0.15 ([d500dc5](https://github.com/cevi/conveniat-webpage/commit/d500dc5b1a2a877d7b3d997294bd05d184dd687a))


### Dependencies

* **deps:** @t3-oss/env-nextjs 0.13 ([6a5cbf3](https://github.com/cevi/conveniat-webpage/commit/6a5cbf3b6958f79a91a8c17ad4158142be8c8318))
* **deps:** dev tooling majors ([84dfa63](https://github.com/cevi/conveniat-webpage/commit/84dfa63e37c330cbeb03aadd03be3acbed317efc))
* **deps:** firebase-admin 14 ([56d22f9](https://github.com/cevi/conveniat-webpage/commit/56d22f96bb7fb575519f183db6d56a91a0181daa))
* **deps:** framer-motion 15 ([d6b38bb](https://github.com/cevi/conveniat-webpage/commit/d6b38bb3c2ab574b636c076543b103508bc62915))
* **deps:** ioredis 6 ([847c547](https://github.com/cevi/conveniat-webpage/commit/847c54739baaa3e913ddefb17745f8d237099727))
* **deps:** lucide-react 1 and react-simple-icons 13 ([648b52c](https://github.com/cevi/conveniat-webpage/commit/648b52c037e3512f127704c9cc4922215101c12a))
* **deps:** major updates checked at runtime ([9b21fb1](https://github.com/cevi/conveniat-webpage/commit/9b21fb1c60e7483dea73f916110995efc2e52847))
* **deps:** major updates that need no runtime check ([9b96fa5](https://github.com/cevi/conveniat-webpage/commit/9b96fa526ade4eae2a372a95e1bce6dc57546eb8))
* **deps:** OpenTelemetry 3 ([271124a](https://github.com/cevi/conveniat-webpage/commit/271124a7b10b361dec3fc037302458e079567846))
* **deps:** posthog-node 6 and @posthog/nextjs-config 2 ([a196db1](https://github.com/cevi/conveniat-webpage/commit/a196db1e62ef4dfa4044f492579355163b9988d3))
* **deps:** qs-esm and require-in-the-middle match their consumers ([126e94e](https://github.com/cevi/conveniat-webpage/commit/126e94e331d17f70d7cb626fda149ae13cd326d9))
* **deps:** react-error-boundary 6 ([eddfa80](https://github.com/cevi/conveniat-webpage/commit/eddfa80c8341bf23c3fb7f9027c10a1c0a2798c8))
* **deps:** remove dependencies nothing uses ([c2b06d9](https://github.com/cevi/conveniat-webpage/commit/c2b06d9e7fbfcb7d2c46ff24af91ab7f078b0ed9))
* **deps:** TypeScript 5.9 ([69f67cd](https://github.com/cevi/conveniat-webpage/commit/69f67cd64cc62dece1d95fb18e29cd5205dd2b2a))
* **deps:** typescript-eslint 8.76 ([69cc77b](https://github.com/cevi/conveniat-webpage/commit/69cc77b93c1a6c09ee12fe7a3efc706076dfdb82))
* **deps:** web-push 4 ([f81e188](https://github.com/cevi/conveniat-webpage/commit/f81e1886d7f81d21da9d5f93a6049cccf196fb96))

## [1.72.1](https://github.com/cevi/conveniat-webpage/compare/v1.72.0...v1.72.1) (2026-12-19)


### Bug Fixes

* **ui:** dropdowns no longer shake when the list almost fits ([bf6e159](https://github.com/cevi/conveniat-webpage/commit/bf6e159c49d0a0e0ab9c52e5c4baa58938f3863e))
* **ui:** dropdowns no longer shake when the list almost fits ([8a58722](https://github.com/cevi/conveniat-webpage/commit/8a58722d4d59595c926bbdbce08a0c218472b8aa))

## [1.72.0](https://github.com/cevi/conveniat-webpage/compare/v1.71.2...v1.72.0) (2026-12-19)


### Features

* **hof-dashboard:** Familienlager gets a Hof dashboard ([0718e50](https://github.com/cevi/conveniat-webpage/commit/0718e50674411947fea9127de3fac4fc8d55dde7))
* **hof-dashboard:** Familienlager gets a Hof dashboard ([b6e9f11](https://github.com/cevi/conveniat-webpage/commit/b6e9f11d49e32931c9f829ee82b634ec39ba8392))

## [1.71.2](https://github.com/cevi/conveniat-webpage/compare/v1.71.1...v1.71.2) (2026-12-19)


### Bug Fixes

* **docker:** mongo 9.0.9 and redis 8.10.5 in every stack ([52cb3e6](https://github.com/cevi/conveniat-webpage/commit/52cb3e64d1f1174b3b6d44584b070ce550760fa1))
* **docker:** mongo 9.0.9 and redis 8.10.5 in every stack ([7be9e4f](https://github.com/cevi/conveniat-webpage/commit/7be9e4f50b4190d82b209ac157c11e61f05b9af4))


### Dependencies

* **deps:** bump Payload CMS to 3.97.0 for the december security release ([ac62b75](https://github.com/cevi/conveniat-webpage/commit/ac62b754f3fed381854db941ec269d38e8291d63))
* **deps:** bump Payload CMS to 3.97.0 for the december security release ([ec6bb87](https://github.com/cevi/conveniat-webpage/commit/ec6bb872cb9df1e2d80bdabf3e34a2770b5a1334))
* **deps:** minor and patch updates ([cb039de](https://github.com/cevi/conveniat-webpage/commit/cb039de721488d4db85bb39c3b84376869ac5fb6))
* **deps:** minor and patch updates ([01405e1](https://github.com/cevi/conveniat-webpage/commit/01405e19150e2fcdd713e164e12fdd75f5a454ae))

## [1.71.1](https://github.com/cevi/conveniat-webpage/compare/v1.71.0...v1.71.1) (2026-12-18)


### Bug Fixes

* **docker:** bump Node to 24.24 for the December 2026 security release ([bc28405](https://github.com/cevi/conveniat-webpage/commit/bc28405eea0bd2a5d8591fa98e370f7d52162eb4))
* **docker:** bump Node to 24.24 for the December 2026 security release ([fbbf0a6](https://github.com/cevi/conveniat-webpage/commit/fbbf0a6d3a6926af70479ef34c733d0aca2cc52e))
* **docker:** bump SeaweedFS to 4.58 for its security fixes ([3a4112f](https://github.com/cevi/conveniat-webpage/commit/3a4112f5489b7acc8c7a2432deaf8f241bd40837))
* **docker:** bump SeaweedFS to 4.58 for its security fixes ([e955160](https://github.com/cevi/conveniat-webpage/commit/e955160a7e705ab8b3e40b9e3d08d8f94df49015))
* **menu:** no Reservationen entry, there is no page behind it ([edcead5](https://github.com/cevi/conveniat-webpage/commit/edcead598577e8d200644ecc5c20799da6830954))
* **menu:** no Reservationen entry, there is no page behind it ([f7073d3](https://github.com/cevi/conveniat-webpage/commit/f7073d3e2a1c6724ad63941bc084ee9c10c3dbd7))

## [1.71.0](https://github.com/cevi/conveniat-webpage/compare/v1.70.2...v1.71.0) (2026-12-16)


### Features

* **forms:** a redirect address per language ([2918376](https://github.com/cevi/conveniat-webpage/commit/291837674c325c4350a871c024f6f088443f122c))
* **i18n:** the address decides the language ([fa92d22](https://github.com/cevi/conveniat-webpage/commit/fa92d22283597fa61fd3551d3625dbb6bd0c73b7))
* **i18n:** the address decides the language ([4ad1ab7](https://github.com/cevi/conveniat-webpage/commit/4ad1ab75ccec0cb42b5cca6dc84f7da1963a6712))


### Bug Fixes

* **i18n:** address the Greptile review of the address-decides model ([bbcf0f5](https://github.com/cevi/conveniat-webpage/commit/bbcf0f5ce55ef0e72423853cd6feb92df64c0cf1))
* **i18n:** address the review of the address-decides model ([6224003](https://github.com/cevi/conveniat-webpage/commit/6224003e0ea3afdaab86709b69551035dbdced02))
* **i18n:** only a language choice writes the locale cookie ([cdfc52c](https://github.com/cevi/conveniat-webpage/commit/cdfc52cfeac749e6a2af10a93459ca6587b92dc2))


### Dependencies

* **deps:** update next.js to 16.5.2 for the december security release ([a690eed](https://github.com/cevi/conveniat-webpage/commit/a690eed960cfb163e5412a44f37eaaab4c5ac819))
* **deps:** update next.js to 16.5.2 for the december security release ([5bc7a20](https://github.com/cevi/conveniat-webpage/commit/5bc7a20c25b6210955c86df402149113ed2191ae))

## [1.70.2](https://github.com/cevi/conveniat-webpage/compare/v1.70.1...v1.70.2) (2026-12-15)


### Bug Fixes

* **hof-dashboard:** measure a Hof against its Standortbestimmung ([f972ddc](https://github.com/cevi/conveniat-webpage/commit/f972ddcd49f3ddd40e099aa1bbb81f195772e9f4))
* **hof-dashboard:** measure a Hof against its Standortbestimmung ([c6584ee](https://github.com/cevi/conveniat-webpage/commit/c6584ee8439c7e827e08ed1a3f526b524f2efea8))
* **i18n:** a prefetched link no longer switches the language ([300b0c3](https://github.com/cevi/conveniat-webpage/commit/300b0c3016aa5a2cc9648e706a94dc68a806407c))
* **i18n:** a prefetched link no longer switches the language ([48b449d](https://github.com/cevi/conveniat-webpage/commit/48b449dc068f1963a6b9e09b9801465a106ea3b9))
* **i18n:** close the remaining ways a prefetch switches the language ([d5b6dac](https://github.com/cevi/conveniat-webpage/commit/d5b6dac64b880c2aa27220fedf045c5d73517b43))

## [1.70.1](https://github.com/cevi/conveniat-webpage/compare/v1.70.0...v1.70.1) (2026-12-11)


### Dependencies

* **deps:** bump the npm_and_yarn group across 1 directory with 2 updates ([1613e17](https://github.com/cevi/conveniat-webpage/commit/1613e17f38efbfe987565a54e77a26e51b63c6c0))
* **deps:** bump the npm_and_yarn group across 1 directory with 2 updates ([0333143](https://github.com/cevi/conveniat-webpage/commit/03331431bb91b47834c71019e8d6bfaa715edc96))

## [1.70.0](https://github.com/cevi/conveniat-webpage/compare/v1.69.0...v1.70.0) (2026-12-05)


### Features

* **visit-day:** who stays in the Goms says whether they take the train ([2171866](https://github.com/cevi/conveniat-webpage/commit/2171866c427aeacd3bde81c3af83cc3dd0663ccc))
* **visit-day:** who stays in the Goms says whether they take the train ([5621d4f](https://github.com/cevi/conveniat-webpage/commit/5621d4fa009ffa220052c76fb5cd87d2177177f7))

## [1.69.0](https://github.com/cevi/conveniat-webpage/compare/v1.68.0...v1.69.0) (2026-12-01)


### Features

* **hof-dashboard:** new views for AVP and Ressort, info cards and a log ([bb950b6](https://github.com/cevi/conveniat-webpage/commit/bb950b69c57925d4400eba91fc979fa6e7ff435b))
* **hof-dashboard:** new views for AVP and Ressort, info cards and a log ([35bf2ac](https://github.com/cevi/conveniat-webpage/commit/35bf2ac94decf14aff2c8726190f716a897ede63))
* **website:** a page can go without the Cevi mark, and the Hof dashboard does ([d3231ee](https://github.com/cevi/conveniat-webpage/commit/d3231eefcc5b9abcfeadee9153e2448f6cf24402))
* **website:** a page can go without the Cevi mark, and the Hof dashboard does ([ea4d726](https://github.com/cevi/conveniat-webpage/commit/ea4d726b90e1baeb6861c10f158facc3179dc025))


### Bug Fixes

* **hof-dashboard:** dropdown labels, kept deadlines, and a log that fails no save ([392c8d0](https://github.com/cevi/conveniat-webpage/commit/392c8d0b994dfab2aacba5f826ff731b24e0c3c9))

## [1.68.0](https://github.com/cevi/conveniat-webpage/compare/v1.67.0...v1.68.0) (2026-11-30)


### Features

* **cms:** applied and ignored corrections can be undone in the publish dialog ([22750e3](https://github.com/cevi/conveniat-webpage/commit/22750e3044334b51497aa4fd48afcfa497098611))
* **cms:** lokalhelden.ch widget block ([0a1e293](https://github.com/cevi/conveniat-webpage/commit/0a1e293032e467a1e788df3562b7b073deffe97e))
* **cms:** the KI-Korrektur keeps Übernehmen and Ignorieren in view ([53ddaf8](https://github.com/cevi/conveniat-webpage/commit/53ddaf8c6a5b5dbcb3c4b5948aa85c271e5f23ed))
* **cms:** the KI-Korrektur marks its suggestions in the text ([0c6f7d3](https://github.com/cevi/conveniat-webpage/commit/0c6f7d311f88bcf8647d9781508d61e77fab49bb))
* **native-push:** read events the app buffered before the listener existed ([a4a2d8a](https://github.com/cevi/conveniat-webpage/commit/a4a2d8a904eab12524066dbda89a4e64c0f3afd0))
* **visit-day:** children under 6 and reasons for travelling without the SBB day pass ([99794df](https://github.com/cevi/conveniat-webpage/commit/99794df1cc44ee1c098fb056efcc7e97bb8eff47))
* **visit-day:** every person and child with lunch is asked what they eat ([ff552f9](https://github.com/cevi/conveniat-webpage/commit/ff552f96c3914dfdf6fb54aaf1e96c2a15086af6))


### Bug Fixes

* **cms:** lokalhelden widget renders once while the page still loads ([7fd9702](https://github.com/cevi/conveniat-webpage/commit/7fd9702b2af4d4c85ebf68d387240b684f4942f2))
* **cms:** undoing a correction keeps newer formatting, and a deletion stays clickable ([a8947e4](https://github.com/cevi/conveniat-webpage/commit/a8947e4b733c1eef3eb09dd05b665bbe9fd37bb7))
* **native-push:** settings no longer repeat events the app buffered ([ba771f0](https://github.com/cevi/conveniat-webpage/commit/ba771f0e0b8cafe149b9b40d26edf1be4c488d3e))
* **visit-day:** a registration holds one travel pass and one meal per person ([7e65703](https://github.com/cevi/conveniat-webpage/commit/7e65703f7a58b1ae51009da979bc1ef0167150bc))
* **visit-day:** children are billed no SBB day pass where the form asks nobody about it ([59adcd6](https://github.com/cevi/conveniat-webpage/commit/59adcd6cd2ceef8d705c4a716429f0844407b58f))

## [1.67.0](https://github.com/cevi/conveniat-webpage/compare/v1.66.0...v1.67.0) (2026-11-30)


### Features

* **forms:** show a Hof its earlier answers from another form ([f721a6e](https://github.com/cevi/conveniat-webpage/commit/f721a6e064c5ed20262a7482953bd2b260de99ac))
* **mcp:** copy the header value and the Claude Code command with the key filled in ([ab8e8e4](https://github.com/cevi/conveniat-webpage/commit/ab8e8e45c1155ae99b16017cba6f282324e04032))
* **mcp:** say on an API key how to connect ChatGPT and Claude ([cc53f96](https://github.com/cevi/conveniat-webpage/commit/cc53f96a3ff9ce1f3c2a5df27d9500dcbc17af7c))


### Bug Fixes

* **cms:** preview shows a card grid whose image is not picked yet ([7384add](https://github.com/cevi/conveniat-webpage/commit/7384add35b4c22438cbe8a3cb4efaf32b04f9145))
* **cms:** preview shows a card grid whose image is not picked yet ([59524c2](https://github.com/cevi/conveniat-webpage/commit/59524c2ea99d0a319c9a05ffe5d2bda1358914f4)), closes [#2357](https://github.com/cevi/conveniat-webpage/issues/2357)
* **cms:** preview shows an accordion whose portrait has no name yet ([a3a2037](https://github.com/cevi/conveniat-webpage/commit/a3a20372a94a6af640f8cc1d2c74ebbc5b8a979f))
* **cms:** preview shows an accordion whose portrait has no name yet ([e45a16b](https://github.com/cevi/conveniat-webpage/commit/e45a16bd4c2b45c8564bad6729ee1f9082980cd2)), closes [#2847](https://github.com/cevi/conveniat-webpage/issues/2847)
* **tracing:** exporting spans no longer aborts a page prerender ([851a09c](https://github.com/cevi/conveniat-webpage/commit/851a09c7ee714e8153442800f2d705f09d882f19))
* **tracing:** exporting spans no longer aborts a page prerender ([11e8e5b](https://github.com/cevi/conveniat-webpage/commit/11e8e5b7e19dce954d49a09bc182841cf9db7777))

## [1.66.0](https://github.com/cevi/conveniat-webpage/compare/v1.65.0...v1.66.0) (2026-11-29)


### Features

* **billing:** leave single form answers out of the report by region ([923cd60](https://github.com/cevi/conveniat-webpage/commit/923cd60a64c8e61c73b3db36392204a21bad5f7f))
* **billing:** weekly mail attaches the Anmeldestand by region ([97ab1f8](https://github.com/cevi/conveniat-webpage/commit/97ab1f890ebf58cda7c57475c2cd0e87fcfdb4d1))
* **billing:** weekly mail attaches the Anmeldestand by region ([fe89ca8](https://github.com/cevi/conveniat-webpage/commit/fe89ca8314e12b1db583cee8a8caac9095684013))
* **cms:** check the text again when the KI-Korrektur fails ([262532a](https://github.com/cevi/conveniat-webpage/commit/262532a7d489dd62e28327138beae21578f31f09))
* **cms:** check the text again when the KI-Korrektur fails ([c0dd6aa](https://github.com/cevi/conveniat-webpage/commit/c0dd6aa5ba18d83bcfef09c48fb187ba6aca0ebe))
* **hof-dashboard:** editors assign the Höfe to their regions ([3d49005](https://github.com/cevi/conveniat-webpage/commit/3d49005d13aad00143b780a4048f9c8607111266))
* **hof-dashboard:** region managers see where the Höfe of their region stand ([5a254ba](https://github.com/cevi/conveniat-webpage/commit/5a254ba719309c713fad02036195425ccf48c47e))
* **hof-dashboard:** region managers see where the Höfe of their region stand ([8cf846f](https://github.com/cevi/conveniat-webpage/commit/8cf846f6f571042cdd9993dfa67ad70b91c216b1))
* **menu:** editors can highlight a pinned menu entry in red ([436c0e2](https://github.com/cevi/conveniat-webpage/commit/436c0e273e93b3d5301bd0f952efd1e5e73cc51d))
* **menu:** editors can highlight a pinned menu entry in red ([c57790c](https://github.com/cevi/conveniat-webpage/commit/c57790c808ff2ccdc9d2c658731d213b63319e95))
* **menu:** highlighted entry is red on a light red background ([5ed601b](https://github.com/cevi/conveniat-webpage/commit/5ed601b48860dc1a535eda14d5f5a2f6ce1279d9))


### Bug Fixes

* **app:** a dropped connection no longer ends in the error or 404 page ([4b79b34](https://github.com/cevi/conveniat-webpage/commit/4b79b3450870796efad998d5c747df2c91d09047))
* **app:** a dropped connection no longer ends in the error or 404 page ([39c3580](https://github.com/cevi/conveniat-webpage/commit/39c3580199c2ea9bfef293b0d66c9796fa7ae1bf))
* **app:** load in Firefox when it blocks site data ([d1c2f5a](https://github.com/cevi/conveniat-webpage/commit/d1c2f5ab7f34242322937ce35d0510708ea4f69e))
* **app:** load in Firefox when it blocks site data ([fa9227c](https://github.com/cevi/conveniat-webpage/commit/fa9227cfc39badaacf1fa4ed7bcaba69747d001c))
* **billing:** report by region keeps absences and adds up to the outlook ([0989a0b](https://github.com/cevi/conveniat-webpage/commit/0989a0bd70eac6d7f5b95a36056d47919a58e954))
* **billing:** report by region leaves test Höfe out and keeps its legend on the page ([e07059f](https://github.com/cevi/conveniat-webpage/commit/e07059fe0f87c4161d92bad0c200ac3bcd7f6141))
* **billing:** report by region leaves test Höfe out and keeps its legend on the page ([cd28fcf](https://github.com/cevi/conveniat-webpage/commit/cd28fcf3cdc51851ae0025674834e394f096ea1f))
* **cms:** a hanging Gemini Flash falls back to Flash-Lite ([b05a403](https://github.com/cevi/conveniat-webpage/commit/b05a403106513d82f1de47057ea1236778b55e1e))
* **cms:** a hanging Gemini Flash falls back to Flash-Lite ([a2e74d9](https://github.com/cevi/conveniat-webpage/commit/a2e74d9f645d603fce9dde7910dc61a5bd766eee))

## [1.65.0](https://github.com/cevi/conveniat-webpage/compare/v1.64.0...v1.65.0) (2026-11-29)


### Features

* **helper-jobs:** the Helferpool exports the helpers again ([96d7dd2](https://github.com/cevi/conveniat-webpage/commit/96d7dd20a2d2b522ac6f609994a72bc6e820d03d))
* **helper-jobs:** the Helferpool exports the helpers again ([90cca4d](https://github.com/cevi/conveniat-webpage/commit/90cca4d317432cf088922be7f9bc55b274d0fa1d))
* **helper-jobs:** the report dialog preselects the helper registration ([ef3ff1e](https://github.com/cevi/conveniat-webpage/commit/ef3ff1eb74f68372c5dbd445ea9f4dcb6d7eabad))


### Dependencies

* **deps:** bump @payloadcms/storage-s3 to 3.94.2 like the rest of Payload ([7294c39](https://github.com/cevi/conveniat-webpage/commit/7294c3933abf9ec7b5deaecf64afb0a95edcf97e))
* **deps:** bump @payloadcms/storage-s3 to 3.94.2 like the rest of Payload ([2e691ad](https://github.com/cevi/conveniat-webpage/commit/2e691ad44a00091bbfe6e19bb1e819dfb857131f))

## [1.64.0](https://github.com/cevi/conveniat-webpage/compare/v1.63.0...v1.64.0) (2026-11-25)


### Features

* **cms:** FAQ entries are filed under categories to filter by ([7ffc61f](https://github.com/cevi/conveniat-webpage/commit/7ffc61f67ccffaefbfbb928a7c68a7ef1b9a4e84))
* **cms:** FAQ entries are filed under categories to filter by ([81d3a56](https://github.com/cevi/conveniat-webpage/commit/81d3a56da88806ea83366ed64f61da063ede38e9))
* **cms:** Gemini proofreads the text in the publish dialog ([480c2db](https://github.com/cevi/conveniat-webpage/commit/480c2db66c38518592df1b6e8c156ac805cb7dd3))
* **cms:** Gemini proofreads the text in the publish dialog ([917bc6e](https://github.com/cevi/conveniat-webpage/commit/917bc6e9278e43475c792100dbe8c730ce5dafed))
* **cms:** proofread with Gemini 3.6 Flash, wait for it with a skip button ([466c911](https://github.com/cevi/conveniat-webpage/commit/466c911ae3f128f5e910d0df8b13f2f71ea5d011))


### Bug Fixes

* **auth:** log the reason Cevi.DB gives when it refuses a login ([82c5667](https://github.com/cevi/conveniat-webpage/commit/82c56670a5087292dc60a91f5834397a65fe4c89))
* **auth:** log the reason Cevi.DB gives when it refuses a login ([0d191d2](https://github.com/cevi/conveniat-webpage/commit/0d191d24e5bd30398ac8b1e52d80258e11fb9dd1))
* **cms:** FAQ row titles follow the website's larger desktop font ([0027bf1](https://github.com/cevi/conveniat-webpage/commit/0027bf1b5a0d3ba1d4425b613a9af85caf76c8da))
* **cms:** proofreading offers only fixes it can apply and checks long text in part ([4c23cf6](https://github.com/cevi/conveniat-webpage/commit/4c23cf649a5a63df9743b8ebf71d56f22848228b))
* **cms:** slug check no longer crashes in the admin form after a failed save ([9b26f96](https://github.com/cevi/conveniat-webpage/commit/9b26f96cecac9618743f1ac4fd9443c6f2837251))
* **cms:** slug check no longer crashes in the admin form after a failed save ([9ff2440](https://github.com/cevi/conveniat-webpage/commit/9ff24405d4d11f3c18a72b3a821dc633377317bc))
* **login:** a failed Cevi.DB login says so and returns to the page it started on ([70ad716](https://github.com/cevi/conveniat-webpage/commit/70ad716fb82bad30d1b5a4bcb275dd8d9acb75d2))
* **login:** a failed Cevi.DB login says so and returns to the page it started on ([382e2c9](https://github.com/cevi/conveniat-webpage/commit/382e2c946a519ded2e9030ed357bfe43f495949f))
* **menu:** language button on desktop opens on the first click ([343c7d4](https://github.com/cevi/conveniat-webpage/commit/343c7d4110cf0379df15705c7171623f8d27ece0))
* **menu:** language button on desktop opens on the first click ([603e9c4](https://github.com/cevi/conveniat-webpage/commit/603e9c469c5897505aa46a02f058de23cc61c753))


### Dependencies

* **deps:** bump Payload CMS to 3.94.2 ([be44cb0](https://github.com/cevi/conveniat-webpage/commit/be44cb04c9a2eb90043f794ec33ab1fde51d7b1a))
* **deps:** bump Payload CMS to 3.94.2 ([24a2e6a](https://github.com/cevi/conveniat-webpage/commit/24a2e6a39fc2207769b4005cd9e400a7ac65afc4))

## [1.63.0](https://github.com/cevi/conveniat-webpage/compare/v1.62.0...v1.63.0) (2026-11-22)


### Features

* **admin:** show queue wait and attempts on an outgoing mail ([42b793a](https://github.com/cevi/conveniat-webpage/commit/42b793a8d763662543e9347796922e283579d5f9))
* **admin:** show queue wait and attempts on an outgoing mail ([30b168a](https://github.com/cevi/conveniat-webpage/commit/30b168a84de5cb9280de4dfb29164b7269cd538e))
* **hof-dashboard:** editors set up the dashboard's tabs in the CMS ([4f9bc97](https://github.com/cevi/conveniat-webpage/commit/4f9bc978ff99a57e27e5cca360fe3c896f92bfc0))
* **hof-dashboard:** editors set up the dashboard's tabs in the CMS ([370ae2c](https://github.com/cevi/conveniat-webpage/commit/370ae2cc8ca78b593df149bef0b0e3c28690e6ec))


### Bug Fixes

* **admin:** read older overrides and reports in the mail history ([cfa139a](https://github.com/cevi/conveniat-webpage/commit/cfa139a31de893a1e3f91de4bc67d6c216f693da))
* **billing:** bill a participation by its highest event role ([b6a5c6b](https://github.com/cevi/conveniat-webpage/commit/b6a5c6b751fb46b920ff8ad8f2cf3459da5b76a6))
* **billing:** bill a participation by its highest event role ([8dc3627](https://github.com/cevi/conveniat-webpage/commit/8dc3627349fe0a4a077007615b64e3de072540c3))
* **billing:** pick the billed role among the priced ones ([27e876b](https://github.com/cevi/conveniat-webpage/commit/27e876b884dea2d6cb721dd2aae569aaaa9dd130))

## [1.62.0](https://github.com/cevi/conveniat-webpage/compare/v1.61.2...v1.62.0) (2026-11-16)


### Features

* **mail:** queue form mails the server refused for its limit, ahead of other mail ([818c320](https://github.com/cevi/conveniat-webpage/commit/818c32080eb8cc506d188415e45a894bb2bce726))
* **mail:** queue form mails the server refused for its limit, ahead of other mail ([7b5466b](https://github.com/cevi/conveniat-webpage/commit/7b5466b3ddf22c07ca34ce6ccb1d9e71f9e57c8f))

## [1.61.2](https://github.com/cevi/conveniat-webpage/compare/v1.61.1...v1.61.2) (2026-11-16)


### Bug Fixes

* **mail:** hold the mail queue when the server refuses for its limit ([7ef481d](https://github.com/cevi/conveniat-webpage/commit/7ef481d6dcc2244fc8765df96709e6119d743e8e))
* **mail:** hold the mail queue when the server refuses for its limit ([79609d8](https://github.com/cevi/conveniat-webpage/commit/79609d817bff0901cd3ca3df70d10360636afa3b))

## [1.61.1](https://github.com/cevi/conveniat-webpage/compare/v1.61.0...v1.61.1) (2026-11-16)


### Bug Fixes

* **content:** balance the wrapped lines of fact descriptions ([ab27b78](https://github.com/cevi/conveniat-webpage/commit/ab27b7808f411995b4b0ff4a3389d62322632c40))
* **content:** balance the wrapped lines of fact descriptions ([706bb6f](https://github.com/cevi/conveniat-webpage/commit/706bb6f4fb9205e037616d89b7c4c3517ccdbd01))

## [1.61.0](https://github.com/cevi/conveniat-webpage/compare/v1.60.0...v1.61.0) (2026-11-15)


### Features

* **visit-day:** price summary beside the Besuchstag form ([6716431](https://github.com/cevi/conveniat-webpage/commit/67164319c1ea1de9c6cd38a84636ec4a6b9ad52b))
* **visit-day:** price summary beside the Besuchstag form ([ec05b00](https://github.com/cevi/conveniat-webpage/commit/ec05b0028da15b3111a44a6171fdc8e0a19faaa9))


### Bug Fixes

* **admin:** join tables no longer overflow under the sidebar ([e35bbd6](https://github.com/cevi/conveniat-webpage/commit/e35bbd63b71d4163a2a605653a4086006a02689c))
* **admin:** join tables no longer overflow under the sidebar ([9e72479](https://github.com/cevi/conveniat-webpage/commit/9e724798ded12ac8bde43f205fa022e2f1169bd6))
* **admin:** name the rows of titled points after their title ([db8e793](https://github.com/cevi/conveniat-webpage/commit/db8e79322f5c8ceda88d60760f9456b1db5fe7e7))
* **admin:** name the rows of titled points after their title ([31fa08a](https://github.com/cevi/conveniat-webpage/commit/31fa08a578beb63f33c0fda9569573790ed79579))
* **countdown:** balance the wrapped description lines ([f936880](https://github.com/cevi/conveniat-webpage/commit/f9368805a968b2a23bba4f1cc62dc9730b060257))
* **countdown:** balance the wrapped description lines ([27803a1](https://github.com/cevi/conveniat-webpage/commit/27803a15d0da4e2a785b07d5946e516f56bbd05b))
* **visit-day:** count every person, find nested fields, show the name error ([0f47083](https://github.com/cevi/conveniat-webpage/commit/0f4708369ece005156553c1a1cafc20897e699d5))

## [1.60.0](https://github.com/cevi/conveniat-webpage/compare/v1.59.0...v1.60.0) (2026-11-15)


### Features

* **helper-shifts:** the Helferpool plans Schichteinsätze with Hof quotas, the AVP sees the Stand, the Schichtleitung marks attendance ([cff0416](https://github.com/cevi/conveniat-webpage/commit/cff0416202025cb058de0e6098d85dcbf14b9bdd))


### Bug Fixes

* **helper-shifts:** address review: shift chat roles and hidden rosters, quota rounding, roster for the Helferpool ([cf1a589](https://github.com/cevi/conveniat-webpage/commit/cf1a58951eaa214daf69602a3fc2931852b69243))

## [1.59.0](https://github.com/cevi/conveniat-webpage/compare/v1.58.0...v1.59.0) (2026-11-14)


### Features

* **helper-jobs:** export the helpers of a helper form by day as Excel ([85b8f37](https://github.com/cevi/conveniat-webpage/commit/85b8f37eef96ea364c1bae9019926c6316dd1866))
* **helper-jobs:** export the helpers of a helper form by day as Excel ([15915f8](https://github.com/cevi/conveniat-webpage/commit/15915f8be2062be5719ea1b1bbb3f85af224f6e5))
* **helper-jobs:** filter the availability export by Ressort ([5b48df1](https://github.com/cevi/conveniat-webpage/commit/5b48df168ee6e3d25f567769d20f42a8a0c6cf6a))

## [1.58.0](https://github.com/cevi/conveniat-webpage/compare/v1.57.1...v1.58.0) (2026-11-13)


### Features

* **chat:** edit messages for a day; forum: Zu tun and the topic protocol ([ebadeb4](https://github.com/cevi/conveniat-webpage/commit/ebadeb4a62cbb0681a6e2465458bd08fa7e71191))
* **forum:** an intro on the first visit, written in the CMS ([521f56b](https://github.com/cevi/conveniat-webpage/commit/521f56b18a4796d786d0d8cd30725e8f262db221))
* **forum:** balanced titles, and pinned posts under their own label ([8e5655b](https://github.com/cevi/conveniat-webpage/commit/8e5655b323546c9599ae34dc2601ebf51b1cd74d))
* **forum:** calmer list rows, like a Discourse topic list ([2ab4be9](https://github.com/cevi/conveniat-webpage/commit/2ab4be92a1909faab25481d25adca9e5fcec134f))
* **forum:** compact topic head, title-first rows and a quiet flag link ([32220d9](https://github.com/cevi/conveniat-webpage/commit/32220d9cd8343fcd81323712978a3323e34d99ed))
* **forum:** conversations, kinds, flags, removals and edits on the server ([c301e3f](https://github.com/cevi/conveniat-webpage/commit/c301e3fd9b79ba8caa9170141d6006a2dd092843))
* **forum:** list rows name the author by their Cevi name ([17d82fb](https://github.com/cevi/conveniat-webpage/commit/17d82fba77538a032f6676a504c509239a034fe5))
* **forum:** moderators decide on flagged replies in place, and on what flags hid ([c241309](https://github.com/cevi/conveniat-webpage/commit/c241309b2350cbd0d91748d58f9c85a0c749a39c))
* **forum:** private conversations, post kinds, flags and moderation with reasons ([2da5e49](https://github.com/cevi/conveniat-webpage/commit/2da5e491cfd44b8054452c74d4471718d318d5ac))
* **forum:** schema for conversations, kinds, flags and removals ([15caaa2](https://github.com/cevi/conveniat-webpage/commit/15caaa253c4efdc12c5e541091e461c857cf4fdb))
* **forum:** the intro as a full-screen layer with the button fixed at the bottom ([d5cfe76](https://github.com/cevi/conveniat-webpage/commit/d5cfe76986f743ebee664a35cac86ce1e318c0df))
* **forum:** topics first, post kinds, flags, removals and private conversations in the app ([a26c707](https://github.com/cevi/conveniat-webpage/commit/a26c7074ec799486057d23292331e9970429335f))


### Bug Fixes

* **app:** forum, story, challenges and wristband screens no longer scroll past their end ([92c432d](https://github.com/cevi/conveniat-webpage/commit/92c432db33204748d289a52cb5724b06648a388b))
* **app:** screens no longer scroll past their end ([2668dfb](https://github.com/cevi/conveniat-webpage/commit/2668dfb228badfa5fb93de3e6e99f7bf38e27e35))
* **app:** tab bar uses the default prefetch ([6da81df](https://github.com/cevi/conveniat-webpage/commit/6da81df836c8233eb3940a4bc97a324248b191e6))
* **app:** tab bar uses the default prefetch ([4c52ffc](https://github.com/cevi/conveniat-webpage/commit/4c52ffc3a5daa8d614f8748b86a178dab1f07445))
* **chat:** the chat list no longer scrolls past its end on a phone ([16ff053](https://github.com/cevi/conveniat-webpage/commit/16ff05392a5fb1b13ccd0fb209842dd71f5b89d8)), closes [#2802](https://github.com/cevi/conveniat-webpage/issues/2802)
* **forum:** access follows the Kernteam and moderation everywhere a message reaches ([572a0b1](https://github.com/cevi/conveniat-webpage/commit/572a0b17a8f835eb59849c5b60076523c8b2f6fc))
* **forum:** deleting a private conversation removes it from the chat list ([e42c99b](https://github.com/cevi/conveniat-webpage/commit/e42c99b6830bee52a87ef68bcfa6066ebd6211b2))
* **forum:** every flag decision pair sizes to its labels and wraps instead of cutting ([8d1d467](https://github.com/cevi/conveniat-webpage/commit/8d1d4676aef60f6667ee5e5fb2dfb604705b3a35))
* **forum:** Freigeben and Ausgeblendet lassen fit side by side on a phone ([052e786](https://github.com/cevi/conveniat-webpage/commit/052e786148c4115aef815f99172177ee47c55a53))
* **forum:** offline, the start page shows its saved topics without waiting for conversations it cannot load ([ab902dd](https://github.com/cevi/conveniat-webpage/commit/ab902ddb2daaee6176157d3ef783201b99e5bf8e))
* **forum:** one reset for a filtered list, a count on the filter button ([0de6123](https://github.com/cevi/conveniat-webpage/commit/0de6123dfa7d8564afb7542bd9c71a1b39e0f03f))
* **forum:** pages scroll only as far as their content, and the header covers the status bar ([9c87745](https://github.com/cevi/conveniat-webpage/commit/9c8774507ee99f8c5e4315a62e99cf0694d5a3e9)), closes [#2803](https://github.com/cevi/conveniat-webpage/issues/2803)
* **forum:** the filter sheet keeps its height, reset sits in its header ([9c00658](https://github.com/cevi/conveniat-webpage/commit/9c00658c9cc3d949974cc754b2e253411ae76460))
* **forum:** the map shows forum posts with the forum's icon, not a flag ([ccebe83](https://github.com/cevi/conveniat-webpage/commit/ccebe83a6bfd0b84f5deb0568c249e248f0c49f5))
* **forum:** the new-post button stays above the tab bar on wide screens ([17fbca5](https://github.com/cevi/conveniat-webpage/commit/17fbca51b52a3ff060f6d9813dc90c5bcffc7119))
* **forum:** the protocol filters by the Zentrale too ([a7c9556](https://github.com/cevi/conveniat-webpage/commit/a7c95568330404b8268d6d56eef57f7d61021bf9))
* **forum:** the start page shows a skeleton of its topics instead of a page it then swaps ([04b3027](https://github.com/cevi/conveniat-webpage/commit/04b30277c69ed79eeaf5e8fb6c6898a3e5c12a7b))
* **forum:** the start page shows a skeleton of its topics instead of a page it then swaps ([b89594a](https://github.com/cevi/conveniat-webpage/commit/b89594a352846a7c21ccaa9ea95a99c5acbb78a8))
* **forum:** what the review in the running app found ([5170f43](https://github.com/cevi/conveniat-webpage/commit/5170f4335ba02c21c05bea19b4e5e8cbc636b7f6))
* **ui:** filter sheets put Zurücksetzen beside their title ([85527c0](https://github.com/cevi/conveniat-webpage/commit/85527c0fff80153690f0547308d988bba950743d))
* **ui:** filter sheets put Zurücksetzen beside their title ([3f30f32](https://github.com/cevi/conveniat-webpage/commit/3f30f3256e930f2e96a4e65ad6faeea48eddbeae))

## [1.57.1](https://github.com/cevi/conveniat-webpage/compare/v1.57.0...v1.57.1) (2026-11-12)


### Dependencies

* **deps:** bump mongoose ([725673d](https://github.com/cevi/conveniat-webpage/commit/725673ded3c1b16e329d83c20a5325b1759e059e))
* **deps:** bump mongoose from 8.24.1 to 8.24.7 in the npm_and_yarn group across 1 directory ([7478175](https://github.com/cevi/conveniat-webpage/commit/747817517b578238151473fb4d388c63e4f13613))

## [1.57.0](https://github.com/cevi/conveniat-webpage/compare/v1.56.0...v1.57.0) (2026-11-11)


### Features

* **auth:** count session refreshes by outcome and reason ([b659c98](https://github.com/cevi/conveniat-webpage/commit/b659c98d0cffa7d35c7c15a9c7bc954c45875a45))
* **auth:** count session refreshes by outcome and reason ([50d4e6c](https://github.com/cevi/conveniat-webpage/commit/50d4e6cb5955c1bb77ce055d04da9172d523a782)), closes [#1665](https://github.com/cevi/conveniat-webpage/issues/1665)
* **billing:** Banana accounts are set in the bill settings ([c0ea7d3](https://github.com/cevi/conveniat-webpage/commit/c0ea7d3d5e0655ec9f47f2bd5720404847f71078))
* **billing:** Banana accounts are set in the bill settings ([9d9ceaa](https://github.com/cevi/conveniat-webpage/commit/9d9ceaa244fc142a8e97671d255a8ff1eecd6181)), closes [#2778](https://github.com/cevi/conveniat-webpage/issues/2778)


### Bug Fixes

* **auth:** a refused refresh says which session it ended and how old its token was ([61a22e4](https://github.com/cevi/conveniat-webpage/commit/61a22e4c1c96a79401d2ae0f3ae098ea1875821a))
* **auth:** a refused refresh says which session it ended and how old its token was ([f92b9dc](https://github.com/cevi/conveniat-webpage/commit/f92b9dc630781311b0a571dd8db9239660038306)), closes [#1665](https://github.com/cevi/conveniat-webpage/issues/1665)
* **hof-dashboard:** no row of the review list is the primary action ([ebf3185](https://github.com/cevi/conveniat-webpage/commit/ebf31851a2cf77b191fa16da23de359631cad850))
* **hof-dashboard:** no row of the review list is the primary action ([7362500](https://github.com/cevi/conveniat-webpage/commit/73625007dfe3d029d3cbedd6ed535d006c136f09))
* **offline:** the offline download no longer hangs at 0% with 20 pages ([292a0a8](https://github.com/cevi/conveniat-webpage/commit/292a0a89c4ae7d6f056b9155b52cb3bf51842536))
* **offline:** the offline download no longer hangs at 0% with 20 pages ([b7ab68a](https://github.com/cevi/conveniat-webpage/commit/b7ab68a5b9c0394a0bada8438de38d9e8a2c67f9)), closes [#2777](https://github.com/cevi/conveniat-webpage/issues/2777)
* **service-worker:** navigations no longer throw a DataCloneError ([d4a29d4](https://github.com/cevi/conveniat-webpage/commit/d4a29d4bb8bf5aa25c985bce0b7ce403698c2e6d))
* **service-worker:** navigations no longer throw a DataCloneError ([20e38b8](https://github.com/cevi/conveniat-webpage/commit/20e38b87ba9694f71e0bafa10aa9cdc922a66540))

## [1.56.0](https://github.com/cevi/conveniat-webpage/compare/v1.55.0...v1.56.0) (2026-11-08)


### Features

* **forms:** helper job cards show the prerequisites ([307dbb2](https://github.com/cevi/conveniat-webpage/commit/307dbb287a163bcbc8fd43301facf4e088485133))
* **forms:** helper job cards show the prerequisites, and the free spots are always current ([a5681a2](https://github.com/cevi/conveniat-webpage/commit/a5681a2ce67ccb44615dca546a559374aff38189))

## [1.55.0](https://github.com/cevi/conveniat-webpage/compare/v1.54.0...v1.55.0) (2026-11-08)


### Features

* **chat:** offer calls only in app builds that declare the microphone ([0fd4257](https://github.com/cevi/conveniat-webpage/commit/0fd4257154a5cd40d0da055e13d2801496e98575))
* **chat:** voice calls in one-to-one chats ([79ce4bc](https://github.com/cevi/conveniat-webpage/commit/79ce4bcbc53eca96b70d529cb5315715af392cdd))
* **forms:** helper jobs with a minimum duration and a link into one branch of a form ([59abf2c](https://github.com/cevi/conveniat-webpage/commit/59abf2cc756befede437e320c22ad040303f68e4))
* **forms:** Sanität helper jobs with a minimum duration and a flyer link ([dff9618](https://github.com/cevi/conveniat-webpage/commit/dff96186b2b37f3ff94071b86f1c59480d3b949d))
* **push:** the Android app lists a chat's messages under their senders ([a4e51d3](https://github.com/cevi/conveniat-webpage/commit/a4e51d3357f09a51cf7389c221ee485112583a23))
* **push:** the Android app lists a chat's messages under their senders ([65343cd](https://github.com/cevi/conveniat-webpage/commit/65343cd892700b4ab5dee722ec26987200e0bd6f))


### Bug Fixes

* **forms:** address review of the helper job minimum duration ([359966b](https://github.com/cevi/conveniat-webpage/commit/359966be445f69133c3de38b4b596c008ea5983a))
* **forum:** a photo is uploaded as the JPEG the chat sends ([6bad4eb](https://github.com/cevi/conveniat-webpage/commit/6bad4ebef145146eb25851907fa8485d0031ceaa))
* **forum:** a photo is uploaded as the JPEG the chat sends ([4e2997e](https://github.com/cevi/conveniat-webpage/commit/4e2997e57992b1c814ced62249ee4610ca8d814a))
* **forum:** a photo the browser cannot preview shows an icon until it is sent ([f6b925b](https://github.com/cevi/conveniat-webpage/commit/f6b925be82f703925e8b86447dfcf9427ee54b69))
* **push:** the foreground chat message reaches the Android app without markdown ([e4086c3](https://github.com/cevi/conveniat-webpage/commit/e4086c391611e60abd5848ac9d9afc487c5cc81e))
* **service-worker:** Flight requests skip the browser HTTP cache ([06087e2](https://github.com/cevi/conveniat-webpage/commit/06087e2e7c303ea18d48e434f93504bb96d6139b))
* **service-worker:** Flight requests skip the browser HTTP cache ([789824f](https://github.com/cevi/conveniat-webpage/commit/789824f73eff370c3b410dbda8f6237b60206975))

## [1.54.0](https://github.com/cevi/conveniat-webpage/compare/v1.53.2...v1.54.0) (2026-11-08)


### Features

* **dashboard:** Schnellzugriff tiles show the icon over the name, three to a row ([d0b66bc](https://github.com/cevi/conveniat-webpage/commit/d0b66bcbfdae3048509d70f103e3ab0a7037728e))
* **dashboard:** Schnellzugriff tiles show the icon over the name, three to a row ([cc72d27](https://github.com/cevi/conveniat-webpage/commit/cc72d27823cd1eb5620ca96d14140e1b5e938aa0))
* **forum:** compact feed rows, quieter empty states and a way from search to writing ([860aa6b](https://github.com/cevi/conveniat-webpage/commit/860aa6bdfc369d47b850d141ccfbbc8f5f51508c))
* **forum:** compact feed rows, quieter empty states and a way from search to writing ([5de8452](https://github.com/cevi/conveniat-webpage/commit/5de845264b0b1b27ca0a76cf689859038b6af711))
* **push:** the app replaces and closes its notifications by tag, like the browser ([af5f42e](https://github.com/cevi/conveniat-webpage/commit/af5f42ef34b475e2802650f8013079b375d5470a))
* **push:** the app replaces and closes its notifications by tag, like the browser ([e2869b6](https://github.com/cevi/conveniat-webpage/commit/e2869b6934925d279e01e79aef2c14b7432ab8e0))
* **schedule:** previous and next day as a pair of pills ([9d6c205](https://github.com/cevi/conveniat-webpage/commit/9d6c205bc7a9d00f4f0148404a2e77d808ec4624))
* **schedule:** previous and next day as a pair of pills ([5af9f63](https://github.com/cevi/conveniat-webpage/commit/5af9f630594d9af47f2dd2fce04e2928f9b6988d))
* **story:** story and challenges for Leitende, edited on a Story-Board ([c466bb7](https://github.com/cevi/conveniat-webpage/commit/c466bb71c63673764a667ddb38679ddc9979c441))
* **story:** story and challenges for Leitende, edited on a Story-Board ([499f538](https://github.com/cevi/conveniat-webpage/commit/499f53809d02b8f4ea4791e82914c3be38ac260c))


### Bug Fixes

* **app:** the header title keeps its descenders and its Montserrat ([002bbb0](https://github.com/cevi/conveniat-webpage/commit/002bbb055563ee7b5e6e037ab14cd39b7d1b0c4b))
* **app:** the header title keeps its descenders and its Montserrat ([5e067dd](https://github.com/cevi/conveniat-webpage/commit/5e067dddc29bea2bc3fbc03d82cffd2ab622d41f))
* **chat:** a failed answer to an emergency question tells the user ([2c19343](https://github.com/cevi/conveniat-webpage/commit/2c193436e41df99e2fe547b7375cd1fc82b2f982))
* **chat:** a failed answer to an emergency question tells the user ([9b5c644](https://github.com/cevi/conveniat-webpage/commit/9b5c644be4f25387cfcb2649e0321dc9c8ae7fb5))
* **chat:** a send or a new chat no longer empties an unloaded chat list ([5be2b8b](https://github.com/cevi/conveniat-webpage/commit/5be2b8b881cfe68352c5549e20b84f87fc61a5be))
* **chat:** a send or a new chat no longer empties an unloaded chat list ([c625566](https://github.com/cevi/conveniat-webpage/commit/c6255666f3a1b19077040243843f5fc5308100ed)), closes [#2184](https://github.com/cevi/conveniat-webpage/issues/2184)
* **chat:** an edited message refreshes in the open thread and the quote ([cb3ad35](https://github.com/cevi/conveniat-webpage/commit/cb3ad3522a45295ed0e167574518596263d21f56))
* **chat:** an edited message refreshes in the open thread and the quote ([bc92999](https://github.com/cevi/conveniat-webpage/commit/bc92999e480412c32bddb2691eb0862182e4aef6)), closes [#1563](https://github.com/cevi/conveniat-webpage/issues/1563)
* **chat:** German and English wording of QR-Code, owners and one more member ([256ae31](https://github.com/cevi/conveniat-webpage/commit/256ae31b7c7e17d72a5eac0aa3316aee36a69bc2))
* **chat:** German and English wording of QR-Code, owners and one more member ([50d8e33](https://github.com/cevi/conveniat-webpage/commit/50d8e33623d6e4579dc69fa8bf0f3b10e2d68c0f))
* **chat:** reaction cap, leave and remove hold under double taps ([c07b0cc](https://github.com/cevi/conveniat-webpage/commit/c07b0cc0c61888b3d71dce85b99053f8357a9c1f))
* **chat:** reaction cap, leave and remove hold under double taps ([49cfd03](https://github.com/cevi/conveniat-webpage/commit/49cfd039522ea072eae5312c3c0b03f60beb8acb)), closes [#2173](https://github.com/cevi/conveniat-webpage/issues/2173)
* **forum:** post stays beside the side rail on desktops ([7a42447](https://github.com/cevi/conveniat-webpage/commit/7a42447f891272b1cac3a4c8be5d509051b67d30))
* **forum:** post stays beside the side rail on desktops ([ec8c49b](https://github.com/cevi/conveniat-webpage/commit/ec8c49b60c5b7d8f7074880c91d8227d4a5f1168))
* **map:** compass clear of the forum flag, second tap turns back to the camp's orientation ([bc34c2b](https://github.com/cevi/conveniat-webpage/commit/bc34c2bff80053263a0f40b0815bd8744fc8e8d0))
* **map:** compass no longer hides under the forum flag and turns back to the camp's orientation ([a2c1514](https://github.com/cevi/conveniat-webpage/commit/a2c1514c54f51292c8ee8f17ede297edd1dbf077))
* **schedule:** keep the session check out of the programme's browser bundle ([3d55c04](https://github.com/cevi/conveniat-webpage/commit/3d55c04415ebb609e90e437c3d8d7d601d93c4c0))
* **story:** address review: pictures after a deleted figure, refresh, empty board, Jetzt ([3a0e286](https://github.com/cevi/conveniat-webpage/commit/3a0e286562fd2e98aee8a503729905580074c8df))
* **story:** let the story team link blocks and places and stay on the board ([eff03c5](https://github.com/cevi/conveniat-webpage/commit/eff03c584f0cb1a2a9eef6014e409d9be823d58a))
* **story:** name story pictures and seeded Rollenspiel blocks in pickers ([153c038](https://github.com/cevi/conveniat-webpage/commit/153c038fda7435ea2f3dea82a15ae8946fc10fce))
* **story:** open events, figures and challenges as full screens like a block ([3a723b4](https://github.com/cevi/conveniat-webpage/commit/3a723b445b8e0cb9eee68c33632519c77ccf26df))
* **ui:** balance the line breaks of short notices and hints ([181733c](https://github.com/cevi/conveniat-webpage/commit/181733c4bf06e1771f3ae6be0b51c8982257787a))
* **ui:** balance the line breaks of short notices and hints ([dfec8c7](https://github.com/cevi/conveniat-webpage/commit/dfec8c7fc0e62e9f60bc806426a56a27b16e027c))
* **wristbands:** show the cancel button of the no-NFC notice as a button ([62d12fd](https://github.com/cevi/conveniat-webpage/commit/62d12fda355d71ec512fe42947020c5e41987fd8))
* **wristbands:** show the cancel button of the no-NFC notice as a button ([6d7c1ae](https://github.com/cevi/conveniat-webpage/commit/6d7c1aeb7236202e6f94ecc34c93e9e609679428))

## [1.53.2](https://github.com/cevi/conveniat-webpage/compare/v1.53.1...v1.53.2) (2026-11-07)


### Bug Fixes

* **app:** load when the browser blocks site data ([5cecc2a](https://github.com/cevi/conveniat-webpage/commit/5cecc2a7d97ebbe1c9d3ae19ae09caa99b2a8e3b))
* **app:** load when the browser blocks site data ([d751fda](https://github.com/cevi/conveniat-webpage/commit/d751fda219f5d450341c16847934bc72eccd4380)), closes [#2358](https://github.com/cevi/conveniat-webpage/issues/2358)
* **app:** mark PostHog events of browsers that block site data ([e91814e](https://github.com/cevi/conveniat-webpage/commit/e91814ee0c4f422c52c53287b27f81f01961d197))
* **app:** mutations fail at once offline instead of waiting unseen ([c887c6d](https://github.com/cevi/conveniat-webpage/commit/c887c6d0d4286525257b50a8414109382bbecfad))
* **app:** mutations fail at once offline instead of waiting unseen ([b29c99c](https://github.com/cevi/conveniat-webpage/commit/b29c99c18590666f35824f95e3d4e7f72fc5ded7)), closes [#2163](https://github.com/cevi/conveniat-webpage/issues/2163)
* **app:** never persist mutations to the offline cache ([4137f71](https://github.com/cevi/conveniat-webpage/commit/4137f718f67956575bcef0827005901c6fa073ea))
* **app:** never persist mutations to the offline cache ([5d7d322](https://github.com/cevi/conveniat-webpage/commit/5d7d322842d059d12f88294034ee3299d6d61e6f)), closes [#2163](https://github.com/cevi/conveniat-webpage/issues/2163)
* **chat:** read receipts still wait for the connection ([54ec24b](https://github.com/cevi/conveniat-webpage/commit/54ec24b4712cb86bddca4a0c8c4ea41b5157f3e7))
* **cms:** the publishing status sees changes inside localized arrays and blocks ([6daab2c](https://github.com/cevi/conveniat-webpage/commit/6daab2cc82a1c6dad87db89258c9103dbb664ec9))
* **cms:** the publishing status sees changes inside localized arrays and blocks ([3780853](https://github.com/cevi/conveniat-webpage/commit/37808530286fdf1886584ee015b89e5fdb698aca))
* **logging:** log the errors behind wrapped errors ([b6bb603](https://github.com/cevi/conveniat-webpage/commit/b6bb60339b65e375d1c825ac5cbd32835722f9c3))
* **logging:** log the errors behind wrapped errors ([bf27102](https://github.com/cevi/conveniat-webpage/commit/bf271021bd213b0567d77e9d449d95b756cc269b))


### Performance

* **prisma:** drop the workarounds the CommonJS client needed ([31e8529](https://github.com/cevi/conveniat-webpage/commit/31e85295292a410ed09afcc8e9cbb65b1f3cd2ed))
* **prisma:** generate the client with prisma-client, so browsers load only its enums ([a6c1c48](https://github.com/cevi/conveniat-webpage/commit/a6c1c4840390ee0e46ee9d7ee741fadd14932767))
* **prisma:** generate the client with prisma-client, so browsers load only its enums ([941e660](https://github.com/cevi/conveniat-webpage/commit/941e660f537feb9518ffd41dfaaa6d4e002d1e2a))

## [1.53.1](https://github.com/cevi/conveniat-webpage/compare/v1.53.0...v1.53.1) (2026-11-07)


### Bug Fixes

* **fonts:** preload the fonts from &lt;head&gt;, not from a Link header ([6cb917e](https://github.com/cevi/conveniat-webpage/commit/6cb917ef52190f329453ba168b4e3373bf43a95c))
* **seo:** turn off iOS format detection so Safari cannot break hydration ([6d9db57](https://github.com/cevi/conveniat-webpage/commit/6d9db57900e0a5613b89ea25b2aff2985d62302f))
* **seo:** turn off iOS format detection so Safari cannot break hydration ([f8df239](https://github.com/cevi/conveniat-webpage/commit/f8df239e6902f6ceab6887409dd45b21cb71e423)), closes [#2726](https://github.com/cevi/conveniat-webpage/issues/2726)


### Performance

* **app:** load the background logo at default priority ([1dd7800](https://github.com/cevi/conveniat-webpage/commit/1dd78001a4c8edc7420c4acdc0f83fa7e229d528))
* **app:** load the background logo at default priority ([6068a5b](https://github.com/cevi/conveniat-webpage/commit/6068a5b395c85748d10dd2f8aa0a8436ea303f5f))
* **cms:** look the public permission up once per request ([bba50c7](https://github.com/cevi/conveniat-webpage/commit/bba50c77282d852f14ace05cb832e1f3438bb872))
* **cms:** look the public permission up once per request ([8df3b6b](https://github.com/cevi/conveniat-webpage/commit/8df3b6b03f887f9d857873480f2a8aee1aa20226))
* **settings:** render the settings in the static shell, profile streams in ([f5a11ec](https://github.com/cevi/conveniat-webpage/commit/f5a11ecdec5c4f19adacd4fbc7741d63fcc27787))
* **settings:** render the settings in the static shell, profile streams in ([4ae9f84](https://github.com/cevi/conveniat-webpage/commit/4ae9f84999797bd8df2a3127195b35ba61850775))

## [1.53.0](https://github.com/cevi/conveniat-webpage/compare/v1.52.3...v1.53.0) (2026-11-07)


### Features

* **cache:** count and trace what each 'use cache' lookup finds ([bf98ba6](https://github.com/cevi/conveniat-webpage/commit/bf98ba6b17f56850536cb319adb7e23b2751edff))
* **cache:** count and trace what each 'use cache' lookup finds ([9ab0917](https://github.com/cevi/conveniat-webpage/commit/9ab09176da14882afb5ae2a935512b59f9f73c4f))
* **chat:** measure SSE delivery lag and why streams reconnect ([327863d](https://github.com/cevi/conveniat-webpage/commit/327863d0f81d8b2a10f989ec8f4dcd16d9ed0744))


### Bug Fixes

* **cache:** give up on a Redis that stops answering after 1 s ([49a489c](https://github.com/cevi/conveniat-webpage/commit/49a489c667b4c95067b6ee904f86e8716b095ae7))
* **chat:** count stream reasons from the previous URL and time failed setups ([6a715af](https://github.com/cevi/conveniat-webpage/commit/6a715af84e4bfc2d32331bb43b01fc85b5261e36))
* **chat:** pass a string to the history API so the service worker can receive it ([122c0fe](https://github.com/cevi/conveniat-webpage/commit/122c0fe50c82b9729c557e1a5e5c2d41f2add85d))
* **chat:** pass a string to the history API so the service worker can receive it ([c656603](https://github.com/cevi/conveniat-webpage/commit/c656603995760010b46caad6ba8bbade321e37c4))
* **cms:** a featured section no longer looks unpublished after every save ([b13ffaa](https://github.com/cevi/conveniat-webpage/commit/b13ffaae467b670251492232d3008ef5a05ef8c9))
* **cms:** a featured section no longer looks unpublished after every save ([d2fcbca](https://github.com/cevi/conveniat-webpage/commit/d2fcbca7bd342f117f782683733497bbbd6bc39f))
* **cms:** a link change in any language and in a global shows as unpublished ([9717278](https://github.com/cevi/conveniat-webpage/commit/9717278d448258086a39ef5aeb73f4d464a6f8ce))
* **cms:** a timeline block shows every entry of its categories, not the first ten ([c0cb7ac](https://github.com/cevi/conveniat-webpage/commit/c0cb7acac708f1721b144089fcc8dad4fcc2a335))
* **cms:** a timeline block shows every entry of its categories, not the first ten ([1ca8fdd](https://github.com/cevi/conveniat-webpage/commit/1ca8fdd504166ddac52e1c409c88a5b51c4e85a6))
* **cms:** an unpublished language no longer reads as published in its tooltip ([fd5779e](https://github.com/cevi/conveniat-webpage/commit/fd5779ec21ac611509323b3350f4cf9f9e506c59))
* **cms:** an unpublished language no longer reads as published in its tooltip ([0a15985](https://github.com/cevi/conveniat-webpage/commit/0a159855593d9949cb6f58bebcad689d30c2cb14))
* **cms:** publishing a language publishes only that language ([d02d4c7](https://github.com/cevi/conveniat-webpage/commit/d02d4c70e7a1a4732a8519b13ceabb323c1a4665))
* **cms:** publishing a language publishes only that language ([0a3dfb9](https://github.com/cevi/conveniat-webpage/commit/0a3dfb9361ee4be4cfd483f0cbcc245126744fbb))
* **cms:** the publishing status counts only changes a visitor would see ([50760ea](https://github.com/cevi/conveniat-webpage/commit/50760eab600ba6cd3acfe2918a0a01fbb605f403))
* **cms:** the publishing status counts only changes a visitor would see ([c353375](https://github.com/cevi/conveniat-webpage/commit/c353375da5664ee7a498672b7c9d101fbcab4fa8))
* **logging:** move per-tick lines to debug and route server console calls through the logger ([41cc6b9](https://github.com/cevi/conveniat-webpage/commit/41cc6b917a9c7d5cce0b420ecf84eaa4982eb7a2))
* **logging:** move per-tick lines to debug and route server console calls through the logger ([e82f3fd](https://github.com/cevi/conveniat-webpage/commit/e82f3fd241a7967f8df542c235c0853b5a41e3c6)), closes [#2222](https://github.com/cevi/conveniat-webpage/issues/2222)


### Performance

* **cms:** store the publishing status so the page list stops re-reading every page ([604519e](https://github.com/cevi/conveniat-webpage/commit/604519e0c7ddcc9a5b38b725cb55df920f69e4f5))
* **cms:** store the publishing status so the page list stops re-reading every page ([2c89ec1](https://github.com/cevi/conveniat-webpage/commit/2c89ec18cacaea6905afc21ec287c25cb6c74129))

## [1.52.3](https://github.com/cevi/conveniat-webpage/compare/v1.52.2...v1.52.3) (2026-11-07)


### Dependencies

* **deps:** update Payload to 3.93.0 and Next.js to 16.4.5 ([f4d1a33](https://github.com/cevi/conveniat-webpage/commit/f4d1a336092358a9c95822c21ee3db877d3a9839))
* **deps:** update Payload to 3.93.0 and Next.js to 16.4.5 ([a58be47](https://github.com/cevi/conveniat-webpage/commit/a58be476c3efdca340d38612156ed230fd7fe641))

## [1.52.2](https://github.com/cevi/conveniat-webpage/compare/v1.52.1...v1.52.2) (2026-11-06)


### Bug Fixes

* **app:** a page of the previous build loads its next page from the server ([4b8b744](https://github.com/cevi/conveniat-webpage/commit/4b8b744af5723993d0828a1b4ac0023497d196cb))
* **app:** reload the page a stale copy was served to, and report failed reloads ([6ba9c85](https://github.com/cevi/conveniat-webpage/commit/6ba9c853e4baec3b5b305302e90a0f44ff772342))
* outdated pages after a release show up in PostHog and Tempo ([74820d6](https://github.com/cevi/conveniat-webpage/commit/74820d62926fd249bb7ef1ebb844c6fbe20d6a50))

## [1.52.1](https://github.com/cevi/conveniat-webpage/compare/v1.52.0...v1.52.1) (2026-11-06)


### Bug Fixes

* **hitobito:** Cevi.DB spans carry the path, not the URL with its query ([5b380d0](https://github.com/cevi/conveniat-webpage/commit/5b380d0e40bc776b4276556ce72351ff11a74b43))
* **hitobito:** Cevi.DB spans carry the path, not the URL with its query ([91c42f1](https://github.com/cevi/conveniat-webpage/commit/91c42f1e968a09a0fd9143fbfdca9f75758ffae2))

## [1.52.0](https://github.com/cevi/conveniat-webpage/compare/v1.51.2...v1.52.0) (2026-11-06)


### Features

* **hitobito:** measure every Cevi.DB request by route and outcome ([f890674](https://github.com/cevi/conveniat-webpage/commit/f89067472366eb2e88344101d9f80e30274aea2d))
* **tracing:** export the event loop delay of every replica ([d1d6943](https://github.com/cevi/conveniat-webpage/commit/d1d694351d5c791296bde6a5b769d0b377d14830))
* **tracing:** name each replica by its node and Swarm task ([b761c76](https://github.com/cevi/conveniat-webpage/commit/b761c76b1214be2ef2d9414b45b2adb3435cf1e1))
* **tracing:** name each replica by its node and Swarm task ([f788534](https://github.com/cevi/conveniat-webpage/commit/f788534d4183f7e7409e94d646a54efd6b78c098))
* **tracing:** one span per Payload query, through Mongoose ([c68e84b](https://github.com/cevi/conveniat-webpage/commit/c68e84b9215ede98eeef0ebaaad08f94dde18499))
* **tracing:** one span per Payload query, through Mongoose ([1a9b07a](https://github.com/cevi/conveniat-webpage/commit/1a9b07a9750a246087d99dad97422d6ef8f92916))
* **tracing:** say on a request's span who it was and what it touched ([ca353ff](https://github.com/cevi/conveniat-webpage/commit/ca353ffc38facb8967b7b07d21f7c53b0e6f7edd))
* **tracing:** say on a request's span who it was and what it touched ([3ac0cce](https://github.com/cevi/conveniat-webpage/commit/3ac0cceb3e2e9783fb3155c68a0743a78802db43))


### Bug Fixes

* **cache:** page shells follow a flush on the other replica ([7a354a4](https://github.com/cevi/conveniat-webpage/commit/7a354a47949b033168ae2d3d126b7fc53b2d59ed))
* **cache:** serve the local shell when Redis is slow to answer ([ff8d56b](https://github.com/cevi/conveniat-webpage/commit/ff8d56be57bb55c6b5caf58cdacc1e21a9198573))
* **chat:** a chat that never existed under its id leaves the cache ([30a24bf](https://github.com/cevi/conveniat-webpage/commit/30a24bf05a99b8e2156791262b95693c9f8f574d))
* **chat:** a chat that never existed under its id leaves the cache ([6707a83](https://github.com/cevi/conveniat-webpage/commit/6707a831ba1f2023502b3de717cda08a35e96ac3))
* **chat:** a push refreshes the chat instead of guessing its message ([a554be5](https://github.com/cevi/conveniat-webpage/commit/a554be52885634e2bcda9ed035554d790f08045d))
* **chat:** alert chats are prefetched where the chat reads them, a push no longer guesses a message ([bb03ac1](https://github.com/cevi/conveniat-webpage/commit/bb03ac1e844bc6490daeee3ee2b4c9b584f42c5b))
* **chat:** pushed and alert chat messages land in the cache the chat reads ([6dfe7e7](https://github.com/cevi/conveniat-webpage/commit/6dfe7e7e8684acfbc8755032d35553b7026de5dd))
* **feature-flags:** every replica reads a changed flag at once ([d58c042](https://github.com/cevi/conveniat-webpage/commit/d58c04284d6874d80bdfd1e113acb430355e4443))
* **forum:** a failed like puts the post back ([6bb9321](https://github.com/cevi/conveniat-webpage/commit/6bb9321467026c0f5cce51c4a75be2e6cb8b9def))
* **forum:** a like refreshes the post wherever it was given ([413b0eb](https://github.com/cevi/conveniat-webpage/commit/413b0eb5401e3a190695655fc6d98bd48d14cc63))
* **forum:** a like refreshes the post wherever it was given ([07e5361](https://github.com/cevi/conveniat-webpage/commit/07e5361e9aa8ab0657a98f537f68c7578597f618))
* **jobs:** job durations in second buckets, not millisecond ones ([914243f](https://github.com/cevi/conveniat-webpage/commit/914243ff4c358ef877be63bcd15b37445bddbfcc))
* **menu:** a release no longer opens pages without the main menu ([412151c](https://github.com/cevi/conveniat-webpage/commit/412151c0b5a07d200f5a421e1ceedf788abad2c7))
* **menu:** a release no longer opens pages without the main menu ([38c96a9](https://github.com/cevi/conveniat-webpage/commit/38c96a992dacb69d02174303eced9db9988cb6fd))
* **service-worker:** answer an offline prefetch without the cached page ([6fbcbb7](https://github.com/cevi/conveniat-webpage/commit/6fbcbb7037d4a50021bbd2dd1168990bff828ff1))
* **service-worker:** answer an offline prefetch without the cached page ([2957ca6](https://github.com/cevi/conveniat-webpage/commit/2957ca6e0df0d3a51a43d6806a5551899de3fe43))
* **tracing:** database instrumentations record into the SDK's provider ([8db2ad9](https://github.com/cevi/conveniat-webpage/commit/8db2ad9712286cd2a329670063a92d858d9ecf0a))
* **tracing:** database instrumentations record into the SDK's provider ([62d13a0](https://github.com/cevi/conveniat-webpage/commit/62d13a0ed57ec193e02cc99d4a714017b603cb0d))
* **tracing:** Prisma spans reach the exporter ([6ba5178](https://github.com/cevi/conveniat-webpage/commit/6ba5178df2e94f26fa4e53ac7bee2ce61741c52b))
* **tracing:** Prisma spans reach the exporter ([9042563](https://github.com/cevi/conveniat-webpage/commit/90425632a65a7fdcc77e6c7abeee3831da2d0a27))

## [1.51.2](https://github.com/cevi/conveniat-webpage/compare/v1.51.1...v1.51.2) (2026-11-06)


### Bug Fixes

* **cms:** publishing status survives a locale without a saved status ([fdfcc74](https://github.com/cevi/conveniat-webpage/commit/fdfcc744e4662295463d0445593770b9d8a35068))
* **cms:** publishing status survives a locale without a saved status ([dc94cbc](https://github.com/cevi/conveniat-webpage/commit/dc94cbc35b7ff3fe171ace8b7c64bd9fa726c26d)), closes [#2144](https://github.com/cevi/conveniat-webpage/issues/2144)
* **dashboard:** wristbands tile shows only its title ([5a0f5c6](https://github.com/cevi/conveniat-webpage/commit/5a0f5c64573a37f2d3b55f07af1f4a976eac6f27))
* **dashboard:** wristbands tile shows only its title ([a62bf92](https://github.com/cevi/conveniat-webpage/commit/a62bf92ba468a500e08f3b807e0c9a252fef143e))
* **forum:** mark pinned posts with a pin instead of section titles ([67516f5](https://github.com/cevi/conveniat-webpage/commit/67516f57d4b43d45b1b35f4bf55a44fb4b963fac))
* **forum:** mark pinned posts with a pin instead of section titles ([8712bd6](https://github.com/cevi/conveniat-webpage/commit/8712bd6c319174673931a4a25219940cbf27fec6))
* **nginx:** client-side navigations download their RSC payload gzipped ([6084168](https://github.com/cevi/conveniat-webpage/commit/60841685b5b5c77b8eb2f6067735648cc2063dd6))
* **nginx:** client-side navigations download their RSC payload gzipped ([f38d23f](https://github.com/cevi/conveniat-webpage/commit/f38d23fc6a594d2680b82a6fd7e92db0544f3794)), closes [#2220](https://github.com/cevi/conveniat-webpage/issues/2220)
* **tracing:** span names carry routes, not Cevi.DB ids ([4862533](https://github.com/cevi/conveniat-webpage/commit/4862533a9395daf67e06701b31c81ea60c6d3015))
* **tracing:** span names carry routes, not Cevi.DB ids ([c521dca](https://github.com/cevi/conveniat-webpage/commit/c521dca7f27c99fb719a30d9e0d3b89f2923c991)), closes [#2221](https://github.com/cevi/conveniat-webpage/issues/2221)
* **trpc:** server renders no longer keep every page in memory ([432fee5](https://github.com/cevi/conveniat-webpage/commit/432fee5993e8116eb1a9aca2980dd8383242de24))
* **trpc:** server renders no longer keep every page in memory ([a694331](https://github.com/cevi/conveniat-webpage/commit/a694331a96a0dcd6beae05ce7a3797f45df42a17))
* **wristbands:** seal the offline list of bands band by band ([98350ae](https://github.com/cevi/conveniat-webpage/commit/98350ae84fb5dd874a43935f329f61fe9528c27a))
* **wristbands:** seal the offline list of bands band by band ([5f0fff4](https://github.com/cevi/conveniat-webpage/commit/5f0fff47c523497c106cf683c361d806d09aa380))
* **wristbands:** shorter text for a band read offline without its signature ([c03546e](https://github.com/cevi/conveniat-webpage/commit/c03546e75f43c0c3f9e5e892abc4409a61867d08))

## [1.51.1](https://github.com/cevi/conveniat-webpage/compare/v1.51.0...v1.51.1) (2026-11-05)


### Bug Fixes

* **chat:** a reason over several lines keeps the staged image's thumbnail square ([01fd3af](https://github.com/cevi/conveniat-webpage/commit/01fd3afa24afab65e00637a9ad981e09d1805f09))
* **chat:** a refused or offline image send says why ([15a6e15](https://github.com/cevi/conveniat-webpage/commit/15a6e15ce164117f64fe80e05c7a1f38106ab60f))
* **chat:** a refused or offline image send says why ([764f812](https://github.com/cevi/conveniat-webpage/commit/764f8123e6608cc52e24ea47357861a194ed1c7b)), closes [#712](https://github.com/cevi/conveniat-webpage/issues/712)
* **push:** address review of the soft notification navigation ([71491c1](https://github.com/cevi/conveniat-webpage/commit/71491c163d282189689a1e12bdee73d926283a71))
* **push:** ask uncontrolled pages briefly, skip the admin panel ([bbd534f](https://github.com/cevi/conveniat-webpage/commit/bbd534f60cd916320f77ea7026f002c376ead47a))
* **push:** ignore receipts for push log entries that no longer exist ([1dc8b5b](https://github.com/cevi/conveniat-webpage/commit/1dc8b5b39c1e4b0e2337c52bceabad73b4323f78))
* **push:** ignore receipts for push log entries that no longer exist ([daa16d8](https://github.com/cevi/conveniat-webpage/commit/daa16d82ee5c66c9b6bc0d7a4f0bfbc14ebbd32c))
* **push:** tapping a notification with the app open no longer reloads it ([cf1073a](https://github.com/cevi/conveniat-webpage/commit/cf1073a1b926a7071475bbc5de5366746b812b55))
* **push:** tapping a notification with the app open no longer reloads it ([dd3c960](https://github.com/cevi/conveniat-webpage/commit/dd3c96076df93ee4fef101e66c68d25e12f9e8a1)), closes [#2189](https://github.com/cevi/conveniat-webpage/issues/2189)
* **schedule:** workshop counts refresh when a screen opens and every five minutes ([baf1553](https://github.com/cevi/conveniat-webpage/commit/baf155317878e9631aaf41bef426501ebbceb495))
* **schedule:** workshop counts refresh when a screen opens and every five minutes ([fe4e614](https://github.com/cevi/conveniat-webpage/commit/fe4e614896d65fa87207b23211fb0044904b909a)), closes [#1640](https://github.com/cevi/conveniat-webpage/issues/1640)


### Performance

* **cms:** stop the publishing status from scanning joined collections ([31d9135](https://github.com/cevi/conveniat-webpage/commit/31d91352d8b7fd6d20d34b866e4aae23b25f72d2))
* **cms:** stop the publishing status from scanning joined collections ([7da9c39](https://github.com/cevi/conveniat-webpage/commit/7da9c39fbfc30f96ae740405882cfa257e0be8c3)), closes [#2146](https://github.com/cevi/conveniat-webpage/issues/2146)

## [1.51.0](https://github.com/cevi/conveniat-webpage/compare/v1.50.0...v1.51.0) (2026-11-05)


### Features

* **admin:** a person's push devices sit on their own tab ([9b52b54](https://github.com/cevi/conveniat-webpage/commit/9b52b5449ff8b7baa3082f567f3a6b7888fc91b5))
* **admin:** a person's push devices sit on their own tab ([1813b98](https://github.com/cevi/conveniat-webpage/commit/1813b989e14353df17e2addb379bef248c9c3b07))
* **admin:** the push history shows each push once ([bd002a2](https://github.com/cevi/conveniat-webpage/commit/bd002a2817d333cfb1d363dc79e7458d092942f8))
* **admin:** the push history shows the last 20 pushes ([9b5fcdb](https://github.com/cevi/conveniat-webpage/commit/9b5fcdb3ea80c15a1743e0b89430d66a624a1ded))
* **besuchstag:** a Kontingent per day for visitors without an Abteilung ([c9a5077](https://github.com/cevi/conveniat-webpage/commit/c9a507724447ce75a254ad113ea01e2a66114df9))
* **besuchstag:** a Kontingent per day for visitors without an Abteilung ([6982bea](https://github.com/cevi/conveniat-webpage/commit/6982bea25673dfa53a3be8dada5ab3734430ad9b))
* **chat:** a tap on the profile picture in the chat details opens it full screen ([9ba207b](https://github.com/cevi/conveniat-webpage/commit/9ba207bda52f95ec1585c2d362ccfa11560e1b46))
* **chat:** a tap on the profile picture in the chat details opens it full screen ([0e44d5a](https://github.com/cevi/conveniat-webpage/commit/0e44d5a8871d8454930d6017405aea8f43a6a279))
* **chat:** photos are sent at 1600 pixels, HEIC included ([e565352](https://github.com/cevi/conveniat-webpage/commit/e565352521506ca97eab2f0a41ee56394717042b))
* **chat:** photos are sent at 1600 pixels, HEIC included ([252ed67](https://github.com/cevi/conveniat-webpage/commit/252ed67767f82da1f9a11abb65ba60ff66bbc44d))
* **forum:** a private report is the same composer, switched to private ([68a2844](https://github.com/cevi/conveniat-webpage/commit/68a2844b3c74c77af7fd0f965e4a9c9235043364))
* **forum:** a switch to approve posts before they are published ([0d419e5](https://github.com/cevi/conveniat-webpage/commit/0d419e5f6789fab3b51007cf0a5d598d0b69c8ba))
* **forum:** a topic's Kernteam comes from Funktionen und Adressbuch ([b5965e8](https://github.com/cevi/conveniat-webpage/commit/b5965e812f2d99a59aeed4b6acbc4752eb0b9ced))
* **forum:** private reports replace the support chats ([2185ee2](https://github.com/cevi/conveniat-webpage/commit/2185ee22dd42e33fcee82114837319570d00805b))
* **forum:** report a spot on the map as a forum post ([7f1b8ad](https://github.com/cevi/conveniat-webpage/commit/7f1b8adadee7c6093bd0c578c0b86984e1c17915))
* **forum:** similar posts by full-text search ([1530c8a](https://github.com/cevi/conveniat-webpage/commit/1530c8a1f7c9428a19eccd7283d6dc72fccfbafb))
* **forum:** the conveniat27 forum ([51e69dd](https://github.com/cevi/conveniat-webpage/commit/51e69dda7d36e12f7b325ca4a285e1959e6d3c5d))
* **forum:** the forum pages in the app ([ac52d0e](https://github.com/cevi/conveniat-webpage/commit/ac52d0ec852cd65aa76368a6051c97919e27cae2))
* **forum:** the forum protocol in the admin panel ([635bbfb](https://github.com/cevi/conveniat-webpage/commit/635bbfb73b5b6bd174af805f3187551522dea4ff))
* **forum:** the Kernteam's comments are marked as such ([ea44f84](https://github.com/cevi/conveniat-webpage/commit/ea44f84edc709bf30cf7f9c9f333e4b93ba83f5a))
* **forum:** the Zentrale, a queue for whoever handles posts ([1534a18](https://github.com/cevi/conveniat-webpage/commit/1534a189c1e5b49db8c94c74f5fd1e714821e81a))
* **forum:** topics, posts, moderation and the protocol behind them ([1d15d98](https://github.com/cevi/conveniat-webpage/commit/1d15d98f7f8d6392c3db3d384b05a924d3f72b24))
* **home:** the Schnellzugriff choice is saved per account ([0db4e33](https://github.com/cevi/conveniat-webpage/commit/0db4e33d1442b001d7798c5d3594fe5b34be8987))
* **home:** users choose and order the Schnellzugriff tiles ([59c0b6e](https://github.com/cevi/conveniat-webpage/commit/59c0b6e8408338ae9dc00b5e651b04baa74ad6d3))
* **home:** users choose and order the Schnellzugriff tiles ([2acda7b](https://github.com/cevi/conveniat-webpage/commit/2acda7be53272ac3f60f8d49f01d67d549fc133d))
* **push:** the admin panel shows subscriptions the app restored ([baf654e](https://github.com/cevi/conveniat-webpage/commit/baf654e64c1c449966bbf71942b5f52fabb88d32))
* **push:** web apps check in their push subscription once a day ([8ce6d7b](https://github.com/cevi/conveniat-webpage/commit/8ce6d7bb8f98edfddc12db2638c3208c292b2d43))
* **push:** web apps check in their push subscription once a day ([32e6a02](https://github.com/cevi/conveniat-webpage/commit/32e6a02f0914ff1df10a883b419aef1091ec032e))
* **ui:** one toast in the app's own style ([b352bc1](https://github.com/cevi/conveniat-webpage/commit/b352bc1dc1aff05171cc3a2c4d2005b2c758bac3))
* **ui:** one toast in the app's own style ([f0ac467](https://github.com/cevi/conveniat-webpage/commit/f0ac467bfb18a8586fea33cbeb9f1cb2704f0c53))
* **wristbands:** a band tapped in the app opens as a sheet ([826abad](https://github.com/cevi/conveniat-webpage/commit/826abad0e516ff00b56ce1d7ac6f98e6e99aa70f))
* **wristbands:** a station gives the band to whoever stands in front of it ([aefccee](https://github.com/cevi/conveniat-webpage/commit/aefcceec819f4709fa039e9b3eeefa478c585d3d))
* **wristbands:** a tapped band opens its page ([5297ffa](https://github.com/cevi/conveniat-webpage/commit/5297ffab0d017a812809c5f743d46ffc2acd4c0b))
* **wristbands:** hand out bands in a queue, one band after the other ([fcfc46a](https://github.com/cevi/conveniat-webpage/commit/fcfc46a46e142476a1dedb98095de7ec8e072917))
* **wristbands:** NFC wristbands with stations and helpers ([8eb829e](https://github.com/cevi/conveniat-webpage/commit/8eb829ec66798888a1526c4c1bb951d71bdf66f0))
* **wristbands:** only a full admin deletes a band, which resets it for any Hof ([1210cd6](https://github.com/cevi/conveniat-webpage/commit/1210cd68abf29e8d9a264a4f2e7da2fad4eb5972))
* **wristbands:** security and first aid read a band, also offline ([ded0672](https://github.com/cevi/conveniat-webpage/commit/ded06729d9a68b319a3e2365a1e9e44fad4320fd))
* **wristbands:** the band sheet folds the AVP and the chat into the band's card ([a74f68d](https://github.com/cevi/conveniat-webpage/commit/a74f68da2878c3823226eb5100007f9352bbace7))
* **wristbands:** tRPC procedures to program, hand out and read the bands ([1521a0b](https://github.com/cevi/conveniat-webpage/commit/1521a0b4a46d4820c62b95e52aafbd60acb13b37))
* **wristbands:** wristbands collection and the safety team role ([6bfe454](https://github.com/cevi/conveniat-webpage/commit/6bfe454bf204d9952b9f47eb869c5a3e1ecabe20))


### Bug Fixes

* **admin:** explain the two chat visibility fields side by side ([1c05da6](https://github.com/cevi/conveniat-webpage/commit/1c05da6cfbd360cb6de7debcdb544d94b717697b))
* **admin:** explain the two chat visibility fields side by side ([5f23066](https://github.com/cevi/conveniat-webpage/commit/5f2306646fc5817360981d12264715d203ebe6d5))
* **admin:** removing a push device says what it does ([6d6be96](https://github.com/cevi/conveniat-webpage/commit/6d6be9644bf04f644d7eeaf78978264f5d8a80ad))
* **app:** Android opens conveniat27.ch links in the Play Store app ([1ae7abb](https://github.com/cevi/conveniat-webpage/commit/1ae7abbd26be739c49536926cf4fa0582453beee))
* **app:** Android opens conveniat27.ch links in the Play Store app ([1a12990](https://github.com/cevi/conveniat-webpage/commit/1a12990d2410e181f5b5fe4190094d1aff9ec6fb))
* **besuchstag:** the bill mail ends with the official signature ([dc4f4f8](https://github.com/cevi/conveniat-webpage/commit/dc4f4f85eecb020dcbcc3e00f5c33c6a73c04231))
* **besuchstag:** the bill mail ends with the official signature ([7d7e3cc](https://github.com/cevi/conveniat-webpage/commit/7d7e3cc9d8612380d33abefab0c90d4e1a4689e6))
* **chat:** an image key belongs to one message ([cd55630](https://github.com/cevi/conveniat-webpage/commit/cd55630e351493c223ddda945b80e18242d4b0fe))
* **chat:** an image key belongs to one message ([e5cad01](https://github.com/cevi/conveniat-webpage/commit/e5cad017d9b52b15840b3e2bd6e34c7445ddd6f1))
* **chat:** an old or unreachable profile picture opens at its own size ([2489194](https://github.com/cevi/conveniat-webpage/commit/2489194f41ec7fbc57d9bddba02945c2eb81ffe9))
* **chat:** count the sender toward the large-chat threshold, log the fan-out ([9a87335](https://github.com/cevi/conveniat-webpage/commit/9a87335ca70cb3199c92a788519eb9b8cbf4449f))
* **chat:** only the alert of an emergency chat sirens ([61d7b47](https://github.com/cevi/conveniat-webpage/commit/61d7b473d86e9de7a216d2af7362e14c83f5a752))
* **chat:** only the alert of an emergency chat sirens ([7318a47](https://github.com/cevi/conveniat-webpage/commit/7318a47a2f5c73730ad9dda9a9f54128e3bdc439)), closes [#1654](https://github.com/cevi/conveniat-webpage/issues/1654)
* **chat:** photos decode on Safari 16, the HEIC decoder is no chunk ([e74f3fa](https://github.com/cevi/conveniat-webpage/commit/e74f3fa2f6840b1897f2048d5d0c31d8180f9955))
* **cms:** record only published slugs in the slug history ([b58e242](https://github.com/cevi/conveniat-webpage/commit/b58e2422dca1859b49ac4abff9a0bd22b287b500))
* **cms:** record only published slugs in the slug history ([fffdaa2](https://github.com/cevi/conveniat-webpage/commit/fffdaa2c089e92639a89bf13ebc2763f4db06473)), closes [#2147](https://github.com/cevi/conveniat-webpage/issues/2147)
* **forms:** a foreign sender blocks publishing instead of a warning under the field ([6f0c95e](https://github.com/cevi/conveniat-webpage/commit/6f0c95ef728a32800ebc478ada75a67f74050665))
* **forms:** a foreign sender blocks publishing instead of a warning under the field ([65b0f06](https://github.com/cevi/conveniat-webpage/commit/65b0f06350eb2e9fd5bbb3ec4cefedf9569fcebc))
* **forum:** a clean feed that shows only what applies ([a8a9ceb](https://github.com/cevi/conveniat-webpage/commit/a8a9ceb7bf80b127875228edf8894383e5d9e075))
* **forum:** a removed place can be brought back right after ([4abf424](https://github.com/cevi/conveniat-webpage/commit/4abf424a0d07619403e9938cf2388d2169bce33c))
* **forum:** no "Betrifft mich auch" on a private report ([d6fffa2](https://github.com/cevi/conveniat-webpage/commit/d6fffa220ec04bcac334da0be0194f8cf1e4b97f))
* **forum:** Öffentlich is offered only to someone who can post publicly ([6cd6da2](https://github.com/cevi/conveniat-webpage/commit/6cd6da276af486baf71e73cc988aae98310fcdc5))
* **forum:** similar posts stay up while the title is typed ([f829444](https://github.com/cevi/conveniat-webpage/commit/f829444f97abfe8b2229d44be802bcdb668511d4))
* **forum:** the composer always offers Öffentlich or Privat ([ceee37f](https://github.com/cevi/conveniat-webpage/commit/ceee37f4784f0b48c600ff625f45e9ac2f83a588))
* **forum:** the composer says when there is no topic to post in ([205cd58](https://github.com/cevi/conveniat-webpage/commit/205cd580896a09c1ccf2cf2e468f24b8fa7d295d))
* **forum:** the composer shows the spot picked on the map ([cb69254](https://github.com/cevi/conveniat-webpage/commit/cb692549598980e7d7ce9a5e12ccf18873e94006))
* **forum:** the feed always offers a new post ([902708a](https://github.com/cevi/conveniat-webpage/commit/902708ac6c14a701290217bfedb220037dc07507))
* **forum:** the piket moderates before the sync made them a member ([cf8a48a](https://github.com/cevi/conveniat-webpage/commit/cf8a48ad23bc2c206984d612dc054c7f555e75d5))
* **forum:** the private and pending notices wrap balanced ([15166e2](https://github.com/cevi/conveniat-webpage/commit/15166e291ae151bf2110bfc5a45b52804b1d6d5d))
* **forum:** the spot picker covers the screen, its button above the tab bar ([2ebb900](https://github.com/cevi/conveniat-webpage/commit/2ebb900ab0c3c6d6cdca165d5b2c36efcd691369))
* **forum:** the spot picker has its own bar, like an open chat ([c60583f](https://github.com/cevi/conveniat-webpage/commit/c60583f20ec9d54080c828aa266cf319b71d8077))
* **forum:** the spot picker opens at the spot and places the pin where you tap ([8b4aa93](https://github.com/cevi/conveniat-webpage/commit/8b4aa93d33f4e3c93d1ed33abf58e3baa316b9b1))
* **forum:** the whole place card changes the spot, the private hint names the OK ([54beca2](https://github.com/cevi/conveniat-webpage/commit/54beca257384adcc58392b23cbf6ffd51fa54c11))
* **forum:** what the walkthrough of the Zentrale showed ([43f9839](https://github.com/cevi/conveniat-webpage/commit/43f98396a99f4a950cc9d11b92fcdc3cd6a78f67))
* **material:** one quantity cap of 100,000 for items and bookings ([1005456](https://github.com/cevi/conveniat-webpage/commit/1005456ed44ff87aa93f4bdb8930689c3ea4663f))
* **onboarding:** the page no longer jumps while the language menu is open ([7939b38](https://github.com/cevi/conveniat-webpage/commit/7939b3850b1c37cc4d2991e1dce5f05af88d433d))
* **onboarding:** the page no longer jumps while the language menu is open ([42b1b39](https://github.com/cevi/conveniat-webpage/commit/42b1b39af71dc20fa86903c7d67a17390d032199))
* **onboarding:** the start-up recheck takes the shell's locale ([49a23a5](https://github.com/cevi/conveniat-webpage/commit/49a23a5d196d00feb90f36724490410655391bf9))
* **photo-contest:** points per image follow the contest's limit ([9070fac](https://github.com/cevi/conveniat-webpage/commit/9070fac31af57067f871ed4859db41b49d921fab))
* **push:** a finished chat push no longer keeps the message text ([e32ae22](https://github.com/cevi/conveniat-webpage/commit/e32ae22eaa74cb0d9439759559c88b14a5cc2c12))
* **push:** a finished chat push no longer keeps the message text ([9e48e41](https://github.com/cevi/conveniat-webpage/commit/9e48e41815aee314539776492dc80bd8c8a45a9e))
* **push:** a phone that lost its web push subscription gets it back ([a862236](https://github.com/cevi/conveniat-webpage/commit/a86223611e4207ecae4a7c216437fbd2343fcc04))
* **push:** a phone that lost its web push subscription gets it back ([568b0a1](https://github.com/cevi/conveniat-webpage/commit/568b0a107af4b910fe3cdd2e6fe21ee060ac9f47)), closes [#2253](https://github.com/cevi/conveniat-webpage/issues/2253)
* **push:** enabling push says why it failed and allows a retry ([4fbdb15](https://github.com/cevi/conveniat-webpage/commit/4fbdb15816f81947fed09ec414f1ac8568de9b2f))
* **push:** enabling push says why it failed and allows a retry ([0552b28](https://github.com/cevi/conveniat-webpage/commit/0552b281c45739309944efb2c6fa651b0d0cde94)), closes [#2190](https://github.com/cevi/conveniat-webpage/issues/2190)
* **push:** every push shows something on WebKit, also an unreadable one ([1661bcf](https://github.com/cevi/conveniat-webpage/commit/1661bcf8ea10e2d627cb9e82145ebad3becd5742))
* **push:** every push shows something on WebKit, also an unreadable one ([261e93a](https://github.com/cevi/conveniat-webpage/commit/261e93abfb579aa678b0d0129e88f5ed20f07da3))
* **push:** no fresh subscription for a user who turned push off meanwhile ([c94361d](https://github.com/cevi/conveniat-webpage/commit/c94361ded77ce2c756e3755a414eb96ac8d6319c))
* **push:** skipping the push step keeps the restore away for good ([9d8055d](https://github.com/cevi/conveniat-webpage/commit/9d8055d74b801f0da0746632cb8c63aca5f799a2))
* **push:** the push is completed and emptied in one update ([681f623](https://github.com/cevi/conveniat-webpage/commit/681f623ef07ca7fb4a9bae9eb5c56d892bbe23e4))
* review of the shared limits ([6e59d5d](https://github.com/cevi/conveniat-webpage/commit/6e59d5d255d89321d49b4abc1497218904b9a671))
* say so when a deleted chat or a removed reminder could not be saved ([cf1a9ee](https://github.com/cevi/conveniat-webpage/commit/cf1a9eef20b9a5c89e127aa75340f6ef17c35b2a))
* say so when a deleted chat or a removed reminder could not be saved ([7c18503](https://github.com/cevi/conveniat-webpage/commit/7c1850322727f177615babb344fb92de044dc084))
* **schedule:** a star removed offline stays removed ([a07675d](https://github.com/cevi/conveniat-webpage/commit/a07675d8da8898cd4c7d5286a75ca90e24929a76))
* **schedule:** a star removed offline stays removed ([8e0958d](https://github.com/cevi/conveniat-webpage/commit/8e0958dd9bc6546220dfd234884e01e012f1069c))
* **search:** a held Ctrl K toggles the search once ([36607e3](https://github.com/cevi/conveniat-webpage/commit/36607e35c48eeacf394a51e7349859f70bafe58e))
* **search:** Ctrl K closes the open search, tooltip names ⌘ K on a Mac ([13028ba](https://github.com/cevi/conveniat-webpage/commit/13028bafe3389251a9c7446ca357bbf5d7c80eb5))
* **search:** Ctrl K ignores autofill's key-less keydown ([b517e63](https://github.com/cevi/conveniat-webpage/commit/b517e63960c125c8d1a6b0b672ebb6d07e0c1afc)), closes [#2577](https://github.com/cevi/conveniat-webpage/issues/2577)
* **search:** Ctrl K survives autofill, closes the open search and names ⌘ K on a Mac ([41cc8ac](https://github.com/cevi/conveniat-webpage/commit/41cc8acec684883efc49f714ed3a6b56eb13ddd5))
* **service-worker:** one failed request no longer takes the network for down ([3d7a02a](https://github.com/cevi/conveniat-webpage/commit/3d7a02aca6fae5b3dd21f4155bb38c109c1e3b39))
* **service-worker:** one failed request no longer takes the network for down ([f98a1b0](https://github.com/cevi/conveniat-webpage/commit/f98a1b0f73663f15d5c11f35566c16a8a807c771))
* **settings:** a HEIC profile picture is framed and sent as a JPEG ([3c5c8bc](https://github.com/cevi/conveniat-webpage/commit/3c5c8bcac8bfba0adf16ecfc3d7548ee1bd2206c))
* **settings:** a HEIC profile picture is framed and sent as a JPEG ([9618b69](https://github.com/cevi/conveniat-webpage/commit/9618b69bd98691af59c27fe5d640c1ee80491ee9))
* **settings:** the Profilbild sheet chooses a photo and no longer offers Foto aufnehmen ([d238e4f](https://github.com/cevi/conveniat-webpage/commit/d238e4f8b8f523685c6046264083dab709e782df))
* **settings:** the Profilbild sheet chooses a photo and no longer offers Foto aufnehmen ([c25cb32](https://github.com/cevi/conveniat-webpage/commit/c25cb322559e4eca1be51cef26ebc001ac98fd28))
* shared limits for chat, photo contest points and material quantities ([9340817](https://github.com/cevi/conveniat-webpage/commit/934081747c8c0487caf2bc1f287e090e0295df77))
* **wristbands:** a band session starts only once the app closed the last one ([fe2ce89](https://github.com/cevi/conveniat-webpage/commit/fe2ce8922417a9925d49ba270a053cc6a9ebfaf6))
* **wristbands:** a band starts a chat and shows its Hof only once its signature is checked ([03da973](https://github.com/cevi/conveniat-webpage/commit/03da9738adcb7d4157fbd6f24f3028d747007e05))
* **wristbands:** a band tapped from the home screen shows what a second scan unlocks ([7d13853](https://github.com/cevi/conveniat-webpage/commit/7d13853adf6dd2605ca0aa770785efa7a928cc01))
* **wristbands:** a band that fails to save while the app is away is still reported ([3ade560](https://github.com/cevi/conveniat-webpage/commit/3ade5601f75f7f6160b5bd1ac3978ba3026e9fad))
* **wristbands:** a band whose wearer has no app shows no chat icon ([dd555f0](https://github.com/cevi/conveniat-webpage/commit/dd555f0ea58af452d0e25cfba421fdc4228ec564))
* **wristbands:** a band's page finds every AVP and loads the band once ([1a6f32a](https://github.com/cevi/conveniat-webpage/commit/1a6f32ad4325d7f182cda722909316e5f5ddf381))
* **wristbands:** a tapped band never opens a second sheet ([81f4eab](https://github.com/cevi/conveniat-webpage/commit/81f4eabac581915ad350b4c32d80489a9d0e898e))
* **wristbands:** nothing on the band sheet moves when the band is read again ([5ede305](https://github.com/cevi/conveniat-webpage/commit/5ede305f486640270c0fca1571c78d258606833c))
* **wristbands:** only a Hof's AVP and full admins hand out its bands, safe against races ([7f08bb8](https://github.com/cevi/conveniat-webpage/commit/7f08bb817dff1e826e231e005c7cf0676d2eb376))
* **wristbands:** record a band only once the phone has written it ([c0e8a6e](https://github.com/cevi/conveniat-webpage/commit/c0e8a6e1db371a5d219152b3ae65461f11744056))
* **wristbands:** review round: no stolen bands, no band lost on a failed swap, Hauptleitung is AVP ([0efdd00](https://github.com/cevi/conveniat-webpage/commit/0efdd00f1aaad30ede52379ab2931d80fd4bf194))
* **wristbands:** the band page's notices use the app's own toast ([d0de8f9](https://github.com/cevi/conveniat-webpage/commit/d0de8f9b3f765e0f28b62b2825b8f3d870d99c61))
* **wristbands:** the give sheet keeps the band it just gave from opening its own sheet ([ec1b221](https://github.com/cevi/conveniat-webpage/commit/ec1b221ac09abaea05a8df8f140cffa0302a462a))
* **wristbands:** the reader answers offline, without uplink and for spare bands ([6d2ee0e](https://github.com/cevi/conveniat-webpage/commit/6d2ee0ea2212e11562da494012b825008fed5f02))


### Performance

* **chat:** a send reads only the sender's membership ([5dbec9e](https://github.com/cevi/conveniat-webpage/commit/5dbec9e4fff2b50671cf1c16e12fe029378f1d62))
* **chat:** count replies, messages and members over the loaded ids ([695e2b8](https://github.com/cevi/conveniat-webpage/commit/695e2b858ef48ced1dd47770e5c65a116c886a84))
* **chat:** count replies, messages and members over the loaded ids ([3bcb38a](https://github.com/cevi/conveniat-webpage/commit/3bcb38ac6f61025303cf49a11c69e49b0c358b0b))
* **material:** count the items of the setup page in one grouped query ([6f3a59a](https://github.com/cevi/conveniat-webpage/commit/6f3a59a8a0e0b0600a7bd8fafe1b635de4912b59))
* **material:** count the items of the setup page in one grouped query ([3fad087](https://github.com/cevi/conveniat-webpage/commit/3fad087c252e315501da4c104a347e7a7a967d7e))
* **schedule:** a repeat sync no longer rewrites every entry ([435af1e](https://github.com/cevi/conveniat-webpage/commit/435af1e696eea625a42a50db94b79654fb5a97c4))
* **schedule:** a repeat sync no longer rewrites every entry ([2dceaaf](https://github.com/cevi/conveniat-webpage/commit/2dceaafda4af056ca9dfa8db42437c61abdaef70))

## [1.50.0](https://github.com/cevi/conveniat-webpage/compare/v1.49.0...v1.50.0) (2026-11-04)


### Features

* **besuchstag:** a QR bill for every registration ([14ced46](https://github.com/cevi/conveniat-webpage/commit/14ced460262e0b763a9b8dfbc98a9012cfe38b4a))
* **besuchstag:** billing by QR bill ([8f5ac09](https://github.com/cevi/conveniat-webpage/commit/8f5ac098b4f43b8f7ee97548f21057bf6b4a42c3))
* **besuchstag:** PDF preview, status badges and a shorter sidebar ([e342160](https://github.com/cevi/conveniat-webpage/commit/e342160ebe52b78f20c74b7a67327b2ebf43d99b))
* **besuchstag:** reports and Banana cover the Besuchstag bills ([dd5d84b](https://github.com/cevi/conveniat-webpage/commit/dd5d84b392b9bc4c1f963d524cb2e57f04e2a26d))
* **billing:** payments point to a bill of any kind ([fc9bdc7](https://github.com/cevi/conveniat-webpage/commit/fc9bdc79f4e22c4c5afe1af8a82201940a5c05de))
* **billing:** the bank import moves to «Zahlungen» and records its bank data's time ([47e1c53](https://github.com/cevi/conveniat-webpage/commit/47e1c53b63f91bb9f9fb01e69dcbbead936d0fc7))


### Bug Fixes

* **besuchstag:** a bill's PDF is stored once per issue ([9b28808](https://github.com/cevi/conveniat-webpage/commit/9b288082abb4588d5ab81a3e289b8a9925b5e3b9))
* **billing:** camp bills list their payments through the legacy fields ([8335f3d](https://github.com/cevi/conveniat-webpage/commit/8335f3db592a62f68a7c4d0fe62bdaa5a60e03f6))
* **chat:** a quoted image reads as Bild behind its icon, not as its payload ([0e585f1](https://github.com/cevi/conveniat-webpage/commit/0e585f11e4c1dc1f4187e60f85709cdeef4e8849))
* **chat:** a quoted image reads as Bild behind its icon, not as its payload ([f2b89c6](https://github.com/cevi/conveniat-webpage/commit/f2b89c6f0bd327c1c7268b26520bbb42952de7c1))
* **chat:** a reply's parent must be a live message of the same chat ([30c2f74](https://github.com/cevi/conveniat-webpage/commit/30c2f74d2ee049531bb8ef7bffaf8ca2185537e5))
* **chat:** a reply's parent must be a live message of the same chat ([b738f54](https://github.com/cevi/conveniat-webpage/commit/b738f5402f1dff5d8365dfe01f3cef144b84a7e2))
* **chat:** chat list and details show offline and load errors ([c25b0af](https://github.com/cevi/conveniat-webpage/commit/c25b0af5f5390b2dd2357bd1c90bd4957bf93f80))
* **chat:** chat list and details show offline and load errors ([c7dd2dc](https://github.com/cevi/conveniat-webpage/commit/c7dd2dcf54803088e6596ded3d528c60d485d772))
* **chat:** Enter writes a new line on phones ([10c2de1](https://github.com/cevi/conveniat-webpage/commit/10c2de118b0b0cda3694cf45a5d42df8dc453ffe))
* **chat:** Enter writes a new line on phones ([ac5998f](https://github.com/cevi/conveniat-webpage/commit/ac5998f88f47991741f8fb995196aea90b399636))
* **chat:** image pushes say who sent a picture instead of its storage path ([b14e045](https://github.com/cevi/conveniat-webpage/commit/b14e0459275494f6cf830712b489b8b045a7c2e0))
* **chat:** image pushes say who sent a picture instead of its storage path ([b5401ca](https://github.com/cevi/conveniat-webpage/commit/b5401ca6f9540a2f15f6bcf4739a90b6b832b3a0))
* **chat:** leave the in-app banner without an icon ([861e33c](https://github.com/cevi/conveniat-webpage/commit/861e33cd7bebd3b891131e72f1cd398e42dfe6f1))
* **chat:** the database keeps a reply in its parent's chat ([afd2adf](https://github.com/cevi/conveniat-webpage/commit/afd2adf3e607633318f15b77ef5f11169bb70c0e))
* **chat:** the database keeps a reply in its parent's chat ([c124832](https://github.com/cevi/conveniat-webpage/commit/c124832c2062786c3d5e7c03687656dbfeb2c952))
* **db:** replicas take a lock before they run migrations ([2d01416](https://github.com/cevi/conveniat-webpage/commit/2d014167e785a5d4c5c9e758ddebe5c8e2aa5a7e))
* **db:** replicas take a lock before they run migrations ([29c25ae](https://github.com/cevi/conveniat-webpage/commit/29c25aecc2b5eb0f95b6367f6974081a64520b56))
* **push:** drop the in-app banner, the open app notifies through the system ([d0aebaa](https://github.com/cevi/conveniat-webpage/commit/d0aebaa028c77ab3d17ce1e4898995ad51fc0851))
* **push:** drop the in-app banner, the open app notifies through the system ([d9b08a1](https://github.com/cevi/conveniat-webpage/commit/d9b08a1bda7c12339b3363bdf6bd983148b798a6))

## [1.49.0](https://github.com/cevi/conveniat-webpage/compare/v1.48.0...v1.49.0) (2026-11-03)


### Features

* **announcements:** AVP channels follow the Höfe sync ([699daaf](https://github.com/cevi/conveniat-webpage/commit/699daaf6a0ed0d26e4ba6111b29298d2d484eca9))
* **besuchstag:** one field asks whom they visit, the persons and lunch ([292f828](https://github.com/cevi/conveniat-webpage/commit/292f828b1e82c792edd146971a97ffc545c59d0a))
* **besuchstag:** one field asks whom they visit, the persons and lunch ([bbcfd85](https://github.com/cevi/conveniat-webpage/commit/bbcfd853c0b7eedbbbfc5d6d39f2bcfef55f23c2))
* **cms:** image fields in page blocks show a preview ([c779ce8](https://github.com/cevi/conveniat-webpage/commit/c779ce898cdfccd78b474b5c056e5a4e06102055))
* **cms:** image fields in page blocks show a preview ([37a4059](https://github.com/cevi/conveniat-webpage/commit/37a4059ce7f584aef38481f710008f25e092eada))
* **settings:** session recordings move to a Datenschutz sheet in Hilfe ([9632ea8](https://github.com/cevi/conveniat-webpage/commit/9632ea85d2c4cfa767e2ee5d57006a05766520f6))
* **settings:** session recordings move to a Datenschutz sheet in Hilfe ([fc564f5](https://github.com/cevi/conveniat-webpage/commit/fc564f582169a54fd21dc5b56d4e185d8c57cb76))


### Bug Fixes

* **announcements:** the AVP channel reaches the main leaders of the Höfe ([e36f89e](https://github.com/cevi/conveniat-webpage/commit/e36f89ea14e9f91d0b022bc5856d5a3a82b606cd))
* **auth:** a session refresh no longer reads as logged out ([d67cc57](https://github.com/cevi/conveniat-webpage/commit/d67cc576c94bed1e4fe684550321265ad0044caa))
* **auth:** a session refresh no longer reads as logged out ([4e54262](https://github.com/cevi/conveniat-webpage/commit/4e5426298e26dc20d0ff0be135690841a831580a))
* **settings:** the eye in the Profilbild visibility notice sits centred beside its text ([5471745](https://github.com/cevi/conveniat-webpage/commit/547174596387151a280034da6b1b651ed7acfff7))
* **settings:** the eye in the Profilbild visibility notice sits centred beside its text ([2c69b48](https://github.com/cevi/conveniat-webpage/commit/2c69b4884964cc03f7417feeec828fdb36edfc8c))

## [1.48.0](https://github.com/cevi/conveniat-webpage/compare/v1.47.2...v1.48.0) (2026-11-03)


### Features

* **announcements:** channel edit view in tabs, sidebar for the CMS only ([58e2df4](https://github.com/cevi/conveniat-webpage/commit/58e2df4b1874a152ac29e3c2637d259a58f5596a))
* **announcements:** channels for all AVPs, a group picker and a member list ([0449dbe](https://github.com/cevi/conveniat-webpage/commit/0449dbe486fcde39604d240a97ea6940d4d81797))
* **announcements:** channels for all AVPs, a group picker and a member list ([70b4638](https://github.com/cevi/conveniat-webpage/commit/70b4638ea831dc333537ba2be4b5e8e0402ccdd6))
* **besuchstag:** a page search that tells relatives their day ([9377ab1](https://github.com/cevi/conveniat-webpage/commit/9377ab1c3227d0a318f28456c9a2ffa7e07a1a12))
* **besuchstag:** a page search that tells relatives their day ([8fe024e](https://github.com/cevi/conveniat-webpage/commit/8fe024e118b0af75534ed6aae2b6c67e99619489))
* **besuchstag:** places without lunch and visitors without a Hof ([f631931](https://github.com/cevi/conveniat-webpage/commit/f6319316b03dab4f638dfd9ab1220aa13f5ee7f7))
* **besuchstag:** places without lunch and visitors without a Hof ([b5ea5c0](https://github.com/cevi/conveniat-webpage/commit/b5ea5c068b5d2517dfd5798786fa0b8a8f84af71))
* **besuchstag:** the form shows only the chosen Hof's day ([20a42c0](https://github.com/cevi/conveniat-webpage/commit/20a42c0f89728f1bc9d64345390c56a0b0d78747))
* **besuchstag:** the form speaks of the Abteilung, not the Hof ([2ec3fa2](https://github.com/cevi/conveniat-webpage/commit/2ec3fa203e8d114fa95da816b4d16f675e11b762))
* **besuchstag:** the search asks for the Abteilung and ignores "Cevi" ([e9b61cc](https://github.com/cevi/conveniat-webpage/commit/e9b61cc7ba49f81b058097f73cdf26349b45334e))
* **chat:** the leave button says Verlassen ([32873c8](https://github.com/cevi/conveniat-webpage/commit/32873c80d33fe2da09aaea86b066326898a25e7e))
* **chat:** the leave button says Verlassen ([0281189](https://github.com/cevi/conveniat-webpage/commit/0281189d4d50e9238f23b4133b49ee6c2d268fc2))
* **chat:** the leave question names the group ([45504ac](https://github.com/cevi/conveniat-webpage/commit/45504ac521009c1c7d47fbda5a4560b9dbb1c0e9))
* **chat:** the leave question names the group ([353652d](https://github.com/cevi/conveniat-webpage/commit/353652df8cbfa7d211ad450f4bec1dcdfd502d56))
* **cms:** fact list content block ([12ad098](https://github.com/cevi/conveniat-webpage/commit/12ad09860de60b0a477ab13904c8e82413c2306c))
* **cms:** fact list content block ([2399fe5](https://github.com/cevi/conveniat-webpage/commit/2399fe51aa22ca2019fe3b9744e99d6074d4f57d))
* **cms:** internal name for announcement channels ([ad9ad40](https://github.com/cevi/conveniat-webpage/commit/ad9ad4073db0ea8a36c4af40caec227ae21b9865))
* **cms:** internal name for announcement channels ([fb3574d](https://github.com/cevi/conveniat-webpage/commit/fb3574d5647133e3be571c672a1a73b877760e79))
* **hof-dashboard:** sticky breadcrumbs and a review history the Hof sees too ([f709637](https://github.com/cevi/conveniat-webpage/commit/f709637f96b8d5a17d506a01366cd22802bb339c))
* **hof-dashboard:** sticky breadcrumbs and a review history the Hof sees too ([67c775d](https://github.com/cevi/conveniat-webpage/commit/67c775d5fa30ee5e8d46e10ea78902ebd70ceb43))
* **search:** find public PDFs, filter by type, preview Fundstellen ([93dbeb1](https://github.com/cevi/conveniat-webpage/commit/93dbeb1e79546593b391a511a0dfffa31e3e18d8))


### Bug Fixes

* a failed form submission says why, in the page's language ([02de1d2](https://github.com/cevi/conveniat-webpage/commit/02de1d25b2977f33bea410609aba26ab9d97ef74))
* a failed form submission says why, in the page's language ([2dac6eb](https://github.com/cevi/conveniat-webpage/commit/2dac6eb9f7024b48569d9a4fc88f0edc304e0de7))
* **announcements:** live preview shows the chat as members see it ([5196d09](https://github.com/cevi/conveniat-webpage/commit/5196d090ac97ea3236e4bcc7bd9324ceb8064082))
* **announcements:** live preview shows the chat as members see it ([8963cd1](https://github.com/cevi/conveniat-webpage/commit/8963cd1776fbd7c6fe538c42242821d429247bff))
* **announcements:** review findings on the channel audience ([1a5eed3](https://github.com/cevi/conveniat-webpage/commit/1a5eed3e7108aec75ecfc4c9fa985543025d7f4a))
* **app:** balance wrapped titles and short descriptions ([f4d36d1](https://github.com/cevi/conveniat-webpage/commit/f4d36d1725f58e0fb7bc322ad92cf5b90d024921))
* **besuchstag:** a day stays open until both kinds of places are full ([92425fc](https://github.com/cevi/conveniat-webpage/commit/92425fc57f1a957091bb589188466e1bc0fe070b))
* **cache:** a render overlapping a flush no longer writes stale data back ([4043ae1](https://github.com/cevi/conveniat-webpage/commit/4043ae13a976172881615f4ca2f31719f6940465))
* **cache:** a render overlapping a flush no longer writes stale data back ([f2c77ae](https://github.com/cevi/conveniat-webpage/commit/f2c77ae891fdf8fcee38391bc65893fda7bb275b))
* **chat:** a chat created without signal says so under its first line, not in a toast ([5db3a40](https://github.com/cevi/conveniat-webpage/commit/5db3a40ce349633fcdbfbaa1cb68a6a2f774f7e8))
* **chat:** a chat tapped beside an open one shows right away ([6679de8](https://github.com/cevi/conveniat-webpage/commit/6679de863fd17b73cef221b37ce2cd2a6a25c675))
* **chat:** a chat tapped beside an open one shows right away ([9d0a3cd](https://github.com/cevi/conveniat-webpage/commit/9d0a3cddf946efc84aac0e655565f28d1bf20e91))
* **chat:** database pool gives up waiting for a connection after 3 s ([5eaa675](https://github.com/cevi/conveniat-webpage/commit/5eaa675016e908b303789817a39b77003b8d6452))
* **chat:** database pool gives up waiting for a connection after 3 s ([18654f7](https://github.com/cevi/conveniat-webpage/commit/18654f7d61779cfcc509398e48bcf119b082b34b)), closes [#2245](https://github.com/cevi/conveniat-webpage/issues/2245)
* **chat:** leaving a group from the list leaves that group ([55d1465](https://github.com/cevi/conveniat-webpage/commit/55d1465e81c6609c257c3c054663f6e30a2c8c33))
* **chat:** leaving a group from the list leaves that group ([7c17e77](https://github.com/cevi/conveniat-webpage/commit/7c17e778a3c1ecefa65ebd32f0a09a3aee814b56))
* **chat:** spell out the transaction limits the pool timeout sits between ([32dc544](https://github.com/cevi/conveniat-webpage/commit/32dc544afbe971107118593200e060fe9181c9b4))
* **chat:** spell out the transaction limits the pool timeout sits between ([60d5d5d](https://github.com/cevi/conveniat-webpage/commit/60d5d5d4ae2931e5d7729ad338f73ba7c2e09789))
* **cms:** the fact list keeps the width of the text around it ([15e12f4](https://github.com/cevi/conveniat-webpage/commit/15e12f4c17a6a0428ad68c1a0d6b187e908b7f4e))
* failed actions say why, where the user tapped ([de6bdab](https://github.com/cevi/conveniat-webpage/commit/de6bdabae3bbaada852e1d652998f9806a8d4059))
* failed actions say why, where the user tapped ([bf9d4a6](https://github.com/cevi/conveniat-webpage/commit/bf9d4a6225bcb287c9abe168eafe2550db59c47b))
* **form:** review findings on submission failures ([bc44d95](https://github.com/cevi/conveniat-webpage/commit/bc44d951b8ecf8847ddf50a3a0a18cd3935ed1cb))
* review findings on failure feedback ([877d760](https://github.com/cevi/conveniat-webpage/commit/877d76034db4b7e47e6ea5756ac750e527cbd514))
* review findings on the error reasons ([8aad9ad](https://github.com/cevi/conveniat-webpage/commit/8aad9ada23847af5cb7195ae4c342bdb79921c9f))
* routers refuse with a reason, the browser says it in the page's language ([880679d](https://github.com/cevi/conveniat-webpage/commit/880679d43ea279fcabdfb5de7ce7037f9b994d34))
* routers refuse with a reason, the browser says it in the page's language ([2370bfa](https://github.com/cevi/conveniat-webpage/commit/2370bfa0870a68af8b8c8abf501128d37f31df2d))
* **schedule:** a full shift page drops its disabled button, as a full workshop does ([d53d48d](https://github.com/cevi/conveniat-webpage/commit/d53d48dfef733240cf8056a3b4a3e8b4595a4da3))
* **schedule:** a full shift the feed hides still opens from its link ([84ae865](https://github.com/cevi/conveniat-webpage/commit/84ae865ff0eea65c5ba79b3ca51364029d0c6ea0))
* **schedule:** a full shift the feed hides still opens from its link ([21ca895](https://github.com/cevi/conveniat-webpage/commit/21ca895eceb046f61d972ccab6088d8985c25fdf))
* **schedule:** a refused enrolment refreshes the status instead of repeating it ([6ace827](https://github.com/cevi/conveniat-webpage/commit/6ace827716a253ed1269f55dfefa0145166994dc))
* **schedule:** strike through packed items in the Mitnehmen checklist ([e07cb2d](https://github.com/cevi/conveniat-webpage/commit/e07cb2de3f9ea634668ccfe9fef387cff71e49bd))
* **schedule:** strike through packed items in the Mitnehmen checklist ([032dc4c](https://github.com/cevi/conveniat-webpage/commit/032dc4c55e9b6ff2a0bf39dc1c63d7fd1f4fc3f9))
* **search:** links in the search preview close the dialog ([6e7b613](https://github.com/cevi/conveniat-webpage/commit/6e7b613e6cdc7bb3b6154fb6df981d38c6755a64))
* **search:** links in the search preview close the dialog ([873a372](https://github.com/cevi/conveniat-webpage/commit/873a372f18ae8bafcf9da3586b55607ebdc92929))
* **tracing:** mark failed withSpan spans as ERROR ([147056c](https://github.com/cevi/conveniat-webpage/commit/147056c64b82cf4741c211710cb3c31c72809ffe))
* **tracing:** mark failed withSpan spans as ERROR ([34fb338](https://github.com/cevi/conveniat-webpage/commit/34fb33800e5eb50407b6eb6f2196b191e3c4f72a)), closes [#2217](https://github.com/cevi/conveniat-webpage/issues/2217)


### Performance

* **chat:** a refused send no longer loads the chat's members ([c1ce130](https://github.com/cevi/conveniat-webpage/commit/c1ce13083de742fac094ad4da6812a9796e31c33))
* **chat:** a send reads its chat once ([a932843](https://github.com/cevi/conveniat-webpage/commit/a9328435eefaec6c6e7184c0e10c1c32a70be29f))
* **chat:** a send reads its chat once ([88b256e](https://github.com/cevi/conveniat-webpage/commit/88b256ede2a6af3fcffcab668bfa9bdd3a78dd3f)), closes [#2245](https://github.com/cevi/conveniat-webpage/issues/2245)
* **schedule:** count enrolments in the database for the course status ([43189ab](https://github.com/cevi/conveniat-webpage/commit/43189abb5b7f2c5570eda630e7985455d1d3b0ac))
* **schedule:** count enrolments in the database for the course status ([fa5fcfe](https://github.com/cevi/conveniat-webpage/commit/fa5fcfe8d58802d0835e2f85460ef68d1b76857c)), closes [#2165](https://github.com/cevi/conveniat-webpage/issues/2165)
* **schedule:** one read for the organiser's count and roster, no Payload count ([84a4701](https://github.com/cevi/conveniat-webpage/commit/84a47016e2969658a164ec7c70f7c868dba096a2)), closes [#2165](https://github.com/cevi/conveniat-webpage/issues/2165)

## [1.47.2](https://github.com/cevi/conveniat-webpage/compare/v1.47.1...v1.47.2) (2026-11-02)


### Bug Fixes

* **nginx:** pages stream again instead of arriving once fully rendered ([c25721a](https://github.com/cevi/conveniat-webpage/commit/c25721ad1aa7f55f23ee2d2b35aaa2fe87c3c3bf))
* **nginx:** pages stream again instead of arriving once fully rendered ([bc5a5d5](https://github.com/cevi/conveniat-webpage/commit/bc5a5d57e47679883f9d0e3596f9591886d7f981))

## [1.47.1](https://github.com/cevi/conveniat-webpage/compare/v1.47.0...v1.47.1) (2026-11-02)


### Bug Fixes

* a page no longer runs code of the other build during a rolling release ([5f0d867](https://github.com/cevi/conveniat-webpage/commit/5f0d86709792c58c987bc6357d4c2f7f88423f9c))

## [1.47.0](https://github.com/cevi/conveniat-webpage/compare/v1.46.2...v1.47.0) (2026-11-02)


### Features

* **app:** quiet offline banner on one line ([6344234](https://github.com/cevi/conveniat-webpage/commit/6344234ed1ef5f34e350f0914a98c343b913d76c))
* **app:** quiet offline banner on one line ([8a37995](https://github.com/cevi/conveniat-webpage/commit/8a379951575d9304f58241b93ea200ad5e3b49af))
* **tracing:** keep the trace of every reported request error ([0747ef2](https://github.com/cevi/conveniat-webpage/commit/0747ef2b16268a53dafc5f302043d8fee128ad49))
* **tracing:** keep the trace of every reported request error ([18eb9cc](https://github.com/cevi/conveniat-webpage/commit/18eb9cc6252bb1e41f2a4fb3a6fe2aa95ceb6204))


### Bug Fixes

* **cms:** migrate form version placeholders through the raw driver ([f9c6304](https://github.com/cevi/conveniat-webpage/commit/f9c6304194f6ae0ddf1139f3915bb3da1e1e7880))
* **cms:** migrate form version placeholders through the raw driver ([3fa5bb3](https://github.com/cevi/conveniat-webpage/commit/3fa5bb34e2b9ee2b19aa9673196f17f70d9059c8))
* **logging:** request error reports name the request and the trace's sampling ([4f78a1a](https://github.com/cevi/conveniat-webpage/commit/4f78a1ac0949ad59b84a62a39964196dc6393c6f))
* **logging:** request error reports name the request and the trace's sampling ([4d2f7a4](https://github.com/cevi/conveniat-webpage/commit/4d2f7a499b9798ddbd0741ae9f05dac73e8b75d0))
* pointer cursor on buttons ([079b5a2](https://github.com/cevi/conveniat-webpage/commit/079b5a2532995a8b5a6019a11676e31d139dfa38))
* pointer cursor on buttons ([c232312](https://github.com/cevi/conveniat-webpage/commit/c23231266b86e7841523a20c96738b2cbc3c7664))
* **schedule:** drop the comment on the removed hook ([cb9c738](https://github.com/cevi/conveniat-webpage/commit/cb9c7387caf0996c46c61bb01d5e1e71ab7f014f))
* **schedule:** shift enrollment reads offline like the banner ([5f99a9c](https://github.com/cevi/conveniat-webpage/commit/5f99a9c8528c4ef86d5190a480305ce54d1fd593))
* **schedule:** shift enrollment reads offline like the banner ([5f47a5e](https://github.com/cevi/conveniat-webpage/commit/5f47a5e736396714d8b933be5db871a8095f259a))

## [1.46.2](https://github.com/cevi/conveniat-webpage/compare/v1.46.1...v1.46.2) (2026-11-02)


### Bug Fixes

* **app:** a dropped connection no longer takes the header and page with it ([2fe8938](https://github.com/cevi/conveniat-webpage/commit/2fe8938458aeccb9095b929537daeb45720ed7d2))
* **app:** a dropped connection no longer takes the header and page with it ([d787cac](https://github.com/cevi/conveniat-webpage/commit/d787cac5ff2261e8a622f702b0616543bee3036a))
* **app:** the header names the page on the server ([9d9e97b](https://github.com/cevi/conveniat-webpage/commit/9d9e97ba40543d925c0ce7d07f3d9062b91bc7ee))
* **app:** the header names the page on the server ([ec1bcb9](https://github.com/cevi/conveniat-webpage/commit/ec1bcb91fc99e8d2ba9d76c013813164a21e9a66))
* **app:** the page title keeps its shell version when its stream drops ([0dae0b8](https://github.com/cevi/conveniat-webpage/commit/0dae0b8ad61b7d623f0b633d45225dea32aa0179))

## [1.46.1](https://github.com/cevi/conveniat-webpage/compare/v1.46.0...v1.46.1) (2026-11-02)


### Bug Fixes

* **accordion:** keyboard focus marks the card header instead of a square frame ([56d42a4](https://github.com/cevi/conveniat-webpage/commit/56d42a41d353285cfd1a3c386c469cd38469b8af))
* **accordion:** keyboard focus marks the card header instead of a square frame ([ca72ade](https://github.com/cevi/conveniat-webpage/commit/ca72adebfc4a9de0920349384242d5bf701117eb))
* **menu:** pages no longer open with the old menu after a deploy ([4625e22](https://github.com/cevi/conveniat-webpage/commit/4625e2249fded77d0f32fa16df9f228fe0dc919e))
* **menu:** pages no longer open with the old menu after a deploy ([0ca1769](https://github.com/cevi/conveniat-webpage/commit/0ca1769e1ebb53a8640461be1e2c291b5c870969))

## [1.46.0](https://github.com/cevi/conveniat-webpage/compare/v1.45.1...v1.46.0) (2026-11-02)


### Features

* **auth:** let the native apps log in through the system browser ([d9a58c0](https://github.com/cevi/conveniat-webpage/commit/d9a58c060867bc8881b2110b6c2f50e36110ef38))
* **auth:** let the native apps log in through the system browser ([4662a1a](https://github.com/cevi/conveniat-webpage/commit/4662a1afc2c378f65ad88ff6392411596255a389))
* **billing:** find a registration by "Vorname Nachname / Ceviname" ([1253906](https://github.com/cevi/conveniat-webpage/commit/12539063a740ce2f41038ab243958fdc6c6a00d9))
* **billing:** find a registration by "Vorname Nachname / Ceviname" ([c765178](https://github.com/cevi/conveniat-webpage/commit/c765178fefe1ad98ac4a095740b800e910789e6a))
* **hof-dashboard:** desktop layout, a Ressort overview to work from, and material order totals ([0cf576d](https://github.com/cevi/conveniat-webpage/commit/0cf576d31047906373c1b950f532ce94a005d25d))


### Bug Fixes

* **auth:** a session ends with the Cevi.DB refresh token, after 7 days ([33f9293](https://github.com/cevi/conveniat-webpage/commit/33f929396f851d61439036403d1ca12d44ed899b))
* **auth:** a session ends with the Cevi.DB refresh token, after 7 days ([b3da30b](https://github.com/cevi/conveniat-webpage/commit/b3da30b808a7b6851c658df75a94e4422beeacc4))
* **auth:** a token refresh no longer ends the session it renewed ([9c2e86d](https://github.com/cevi/conveniat-webpage/commit/9c2e86d7c662622d98c1a93b1fdc5f9c5143aa2c))
* **auth:** a token refresh no longer ends the session it renewed ([f0c88d3](https://github.com/cevi/conveniat-webpage/commit/f0c88d38cee42bbab9366e840247780a95e8c898)), closes [#1661](https://github.com/cevi/conveniat-webpage/issues/1661)
* **auth:** signing out revokes the session's tokens at Cevi.DB ([9f2fbe8](https://github.com/cevi/conveniat-webpage/commit/9f2fbe87698a42ff471bbc91ed2b5db69f98724b))
* **auth:** signing out revokes the session's tokens at Cevi.DB ([de881ca](https://github.com/cevi/conveniat-webpage/commit/de881ca222c11a0b17e6c769c168b839edc7f529))
* **onboarding:** the login button stops waiting when the app comes back from the browser ([4f3edbb](https://github.com/cevi/conveniat-webpage/commit/4f3edbb4547a8de2d7ff29901e7a6cd2e2719132))
* **onboarding:** the login button stops waiting when the app comes back from the browser ([e516d17](https://github.com/cevi/conveniat-webpage/commit/e516d1730e62cbb68bfc8cae8187a6c2e2cd9b3f))
* **schedule:** a block opened directly renders on the server again ([940beff](https://github.com/cevi/conveniat-webpage/commit/940beff4cbd11ded352e5c3f4f892447992cf884))
* **schedule:** a block opened directly renders on the server again ([eab5a2f](https://github.com/cevi/conveniat-webpage/commit/eab5a2f859757e47bf623cf380214105cc6b7ae2))

## [1.45.1](https://github.com/cevi/conveniat-webpage/compare/v1.45.0...v1.45.1) (2026-11-01)


### Bug Fixes

* **app:** reload a page that runs a chunk of the previous build ([caca26e](https://github.com/cevi/conveniat-webpage/commit/caca26e5455e0be39f61d849903551dd9fb5b659))
* **app:** reload a page that runs a chunk of the previous build ([06cc82b](https://github.com/cevi/conveniat-webpage/commit/06cc82b9e5a35646f819eb152ae1bbf98c9afb2c))
* **app:** tab bar navigates once per tap ([9dbe57c](https://github.com/cevi/conveniat-webpage/commit/9dbe57c3840175c85ef5a694a392f15dfa9a8aaf))
* **app:** tab bar navigates once per tap ([60c33d4](https://github.com/cevi/conveniat-webpage/commit/60c33d47fa5dbc07415569ceef4e462a0202bc39))
* **chat:** the new chat screen is ready again after opening a chat ([ca5facf](https://github.com/cevi/conveniat-webpage/commit/ca5facf1da89daf8a24fe0a16e8e8218e97dd4a8))
* **chat:** the search stays put and the app header names the page on wide screens ([e1a2a38](https://github.com/cevi/conveniat-webpage/commit/e1a2a3859c1f5efbdec3f3131b9a24fac6d2db4e))
* **map:** place drawer header above its scrolling content ([764be90](https://github.com/cevi/conveniat-webpage/commit/764be904e3142733b3eddea0471fc6c83a127b52))
* **map:** place drawer header above its scrolling content ([47a2bda](https://github.com/cevi/conveniat-webpage/commit/47a2bdaa89e378ba706c0dd9e10d033026b44de3))


### Performance

* **forms:** approval link no longer flushes the whole site cache ([5643f45](https://github.com/cevi/conveniat-webpage/commit/5643f455cef6686d045c97e5a2ae807401570bde))
* **forms:** approval link no longer flushes the whole site cache ([2acf0b0](https://github.com/cevi/conveniat-webpage/commit/2acf0b095b26dd6c0f73e01251047b50e654dc82))

## [1.45.0](https://github.com/cevi/conveniat-webpage/compare/v1.44.0...v1.45.0) (2026-11-01)


### Features

* **chat:** hold the undo while touched, say when a chat goes for everyone, undo from the details too ([ca11ca7](https://github.com/cevi/conveniat-webpage/commit/ca11ca7bee7ff37c114fee7d875d75dee5044eef))
* **chat:** undo a chat deleted from the list instead of confirming first ([a75687a](https://github.com/cevi/conveniat-webpage/commit/a75687a261362e9d2c664949853cc3a85701a992))
* **chat:** undo a deleted chat instead of confirming first ([6503306](https://github.com/cevi/conveniat-webpage/commit/6503306f7765271817ae0b340a578c56d5eb619f))
* **schedule:** open a block beside the Programm on wide screens ([4d3ffbb](https://github.com/cevi/conveniat-webpage/commit/4d3ffbb039bf63069aae7ba74195612360792c8a))
* **schedule:** open a block beside the Programm on wide screens ([da6984d](https://github.com/cevi/conveniat-webpage/commit/da6984d52016df564d6bd112d8642996edb53c07))
* **schedule:** show the block that matters most beside the Programm ([4219779](https://github.com/cevi/conveniat-webpage/commit/421977906172b1428dd2464369366d7548cfdc8f))
* **service-worker:** trust Android's verdict on the network at start-up ([f4e1adb](https://github.com/cevi/conveniat-webpage/commit/f4e1adb8074e2ae44bb91f363ea9f52c1e4fbb2a))
* **service-worker:** trust Android's verdict on the network at start-up ([f251575](https://github.com/cevi/conveniat-webpage/commit/f251575903a9a8d00728fa5f0737ca1fb5f8256e))


### Bug Fixes

* **app:** lists keep their search, filters and place under an open item ([ef29107](https://github.com/cevi/conveniat-webpage/commit/ef29107b2e980ac3635427dabb81d4b7194a6c68))
* **app:** programme and map edits reach an open app within two minutes ([af144de](https://github.com/cevi/conveniat-webpage/commit/af144dee1fcf084bf9f072b0f68933d199eb036a))
* **app:** programme and map edits reach an open app within two minutes ([a878e35](https://github.com/cevi/conveniat-webpage/commit/a878e35a5469266c7fe5b5c7595c8e6939df5a20))
* **app:** the bottom navigation steps aside while the keyboard is open ([fcdc9ab](https://github.com/cevi/conveniat-webpage/commit/fcdc9ab7c55bc0bb9b4cad951ea7f2e68cd66466))
* **app:** the bottom navigation steps aside while the keyboard is open ([4f30056](https://github.com/cevi/conveniat-webpage/commit/4f300567dad1a8c6dacbfb9bdecec7497704f8ac))
* **chat:** scanning one's own chat QR code says so ([51bde07](https://github.com/cevi/conveniat-webpage/commit/51bde0750d30989a4704dd992c4f9cd72f7fcf8c))
* **chat:** scanning one's own chat QR code says so ([a18d57d](https://github.com/cevi/conveniat-webpage/commit/a18d57d2211d0dde5eb8d14a8c9215cd6de1bbe9))
* **chat:** swipe red ends at one height under the row divider ([f7d8ed6](https://github.com/cevi/conveniat-webpage/commit/f7d8ed623acfc18306a0f0b324108e2364854b3f))
* **chat:** undo banner no longer covers the card under the desktop list ([92443b2](https://github.com/cevi/conveniat-webpage/commit/92443b2713b4fb2e3db97396eec7282b86fa2e0d))
* **docker:** never rewrite a static asset nginx may be serving ([38eb2a1](https://github.com/cevi/conveniat-webpage/commit/38eb2a1e1d66f5c02ac348acbdbc9b8635c196b0))
* **docker:** never rewrite a static asset nginx may be serving ([2842f16](https://github.com/cevi/conveniat-webpage/commit/2842f1677c87575490ca75440a53835bd8b2411b))
* **forms:** a rejected answer is marked on its step in the helper's language ([fb11e11](https://github.com/cevi/conveniat-webpage/commit/fb11e114e25eeeebdb624a15073e038015b82fef))
* **forms:** a rejected answer is marked on its step in the helper's language ([4661bd5](https://github.com/cevi/conveniat-webpage/commit/4661bd50affbfd7c25d87aa89056c09d1c6c8f87))
* **forms:** answers survive the return from the Cevi.DB login ([ffec37e](https://github.com/cevi/conveniat-webpage/commit/ffec37e9074d8fd4615c91bfc3ecfb5cfb549cb5))
* **forms:** answers survive the return from the Cevi.DB login ([2c4685e](https://github.com/cevi/conveniat-webpage/commit/2c4685efd835b2f670f392dd9ddac5b9db5baf25))
* **hof-dashboard:** feedback typed while the dashboard reloads is saved ([e1411d3](https://github.com/cevi/conveniat-webpage/commit/e1411d37864c493071e24d8b751a5fbabd56da54))
* **hof-dashboard:** feedback typed while the dashboard reloads is saved ([c87db91](https://github.com/cevi/conveniat-webpage/commit/c87db9142721955b32973f770bdf0e33b012f158))
* load a stylesheet again after the connection dropped ([8395412](https://github.com/cevi/conveniat-webpage/commit/8395412ff96bbbbf39449cc268108d2a1d85e245))
* **map:** a place nobody translated keeps its German name ([faed198](https://github.com/cevi/conveniat-webpage/commit/faed19885058169ee81d3ab4546b21685c257503))
* **map:** a place nobody translated keeps its German name ([40e04ab](https://github.com/cevi/conveniat-webpage/commit/40e04abb20ec89d9e3b09ac62dcf4e72674300e2))
* **map:** the attribution is in place when the map first opens ([ddc700a](https://github.com/cevi/conveniat-webpage/commit/ddc700ada551a0935b28a836457fff2be839a722))
* **map:** the attribution is in place when the map first opens ([1f59cef](https://github.com/cevi/conveniat-webpage/commit/1f59cef54e1f92e934be345cd0448458e74482ba))
* **schedule:** the Programm keeps its search, filters and place under an open block ([d079792](https://github.com/cevi/conveniat-webpage/commit/d07979279d2ca998e90f53b6e38101c60fec0201))
* **service-worker:** answer hashed static files from any cache ([4d5c1bb](https://github.com/cevi/conveniat-webpage/commit/4d5c1bbb5e27957d2029314deb455fa76dab64b7))
* **service-worker:** answer hashed static files from any cache ([155a1c9](https://github.com/cevi/conveniat-webpage/commit/155a1c94b578ebca62d82903c3eba5328f117402))
* **service-worker:** stop waiting on a network that does not answer ([679c181](https://github.com/cevi/conveniat-webpage/commit/679c181352869322a753c8871649172be319a107))
* **service-worker:** stop waiting on a network that does not answer ([0f422b7](https://github.com/cevi/conveniat-webpage/commit/0f422b7867dae818180b847671b4f509183767a0))
* **ui:** a deployment overrides only its colours, not the whole Tailwind config ([2f90052](https://github.com/cevi/conveniat-webpage/commit/2f90052a8a2392a31b3d743dc8fc10253854e777))
* **ui:** a deployment overrides only its colours, not the whole Tailwind config ([e677920](https://github.com/cevi/conveniat-webpage/commit/e677920c31d9a32388b3b568c7ec8608dec087fc))


### Performance

* **map:** the map is kept between visits instead of built again ([b54c435](https://github.com/cevi/conveniat-webpage/commit/b54c435964953e2eb84d90bf5df595af71ca6671))
* **map:** the map is kept between visits instead of built again ([02b204b](https://github.com/cevi/conveniat-webpage/commit/02b204bbce911d17d49047aca3911d888180c794)), closes [#688](https://github.com/cevi/conveniat-webpage/issues/688)
* **map:** the map reads its places and programme from the persisted queries ([51fb686](https://github.com/cevi/conveniat-webpage/commit/51fb68688bc000102e29c528da5cdd3833f4f5ed))
* **map:** the map reads its places and programme from the persisted queries ([be7a6b5](https://github.com/cevi/conveniat-webpage/commit/be7a6b5d842cab038a19cafef20d7649c9c17311))
* **onboarding:** start the app past the entrypoint once onboarding is done ([b241c36](https://github.com/cevi/conveniat-webpage/commit/b241c36a3d90bb723b79c8ab1c7b6176a175cae9))
* **onboarding:** start the app past the entrypoint once onboarding is done ([4baf1a5](https://github.com/cevi/conveniat-webpage/commit/4baf1a5e4f7541c3c87fb390c62692bdd2c4d132))
* serve CSS as cached stylesheets instead of inlining it ([b8b0edf](https://github.com/cevi/conveniat-webpage/commit/b8b0edf2e8aaef8dca55f6da8b4a4a60c5f28588))
* **trpc:** hold queries while the network does not answer ([d5fd8b6](https://github.com/cevi/conveniat-webpage/commit/d5fd8b681c2ad76d8e8e7ebd26c8aae29846b3c2))
* **trpc:** hold queries while the network does not answer ([c7ac445](https://github.com/cevi/conveniat-webpage/commit/c7ac445c2bca0cb29cb4caf4a4cbecb94a45007c))

## [1.44.0](https://github.com/cevi/conveniat-webpage/compare/v1.43.0...v1.44.0) (2026-11-01)


### Features

* **app:** offer the app from the header instead of a bar at the bottom ([a982f92](https://github.com/cevi/conveniat-webpage/commit/a982f92101d43bdad107f8d0a0b05dfbcc250c3d))
* **app:** offer the app from the header instead of a bar at the bottom ([7373dc4](https://github.com/cevi/conveniat-webpage/commit/7373dc45db8dc40ce4983c454cc891acfb19e5f9))
* **chat:** order chat messages by a per-chat position and keep read markers as positions ([d9b4696](https://github.com/cevi/conveniat-webpage/commit/d9b46962db88cf151fc03808fc7cdec1c18f4620))


### Bug Fixes

* **app:** pages ask the app to draw under the status bar and get its height ([53fa150](https://github.com/cevi/conveniat-webpage/commit/53fa15051d90ae555ab11b6002e03c309641cc01))
* **app:** pages tell the app that they leave room for the status bar ([a2ee331](https://github.com/cevi/conveniat-webpage/commit/a2ee331f7626aa48362027b08aef82696313200f))
* **app:** red buttons show keyboard focus on their own surface ([01256ed](https://github.com/cevi/conveniat-webpage/commit/01256ed6c44deba1ac3c37084a96e55d0847cbd7))
* **app:** red buttons show keyboard focus on their own surface ([8ca26e6](https://github.com/cevi/conveniat-webpage/commit/8ca26e60e338400cd60293a0e2d8ffe6094075af))
* **app:** the bottom navigation shows keyboard focus like a row ([f3d4297](https://github.com/cevi/conveniat-webpage/commit/f3d429715e7a52b1735dfba4248a2edc49e3450f))
* **app:** the bottom navigation shows keyboard focus like a row ([b798655](https://github.com/cevi/conveniat-webpage/commit/b798655fce1e67fc71614003fc609d322750b41d))
* **app:** the remaining controls show keyboard focus on their own surface ([84cae75](https://github.com/cevi/conveniat-webpage/commit/84cae75737f9775768d68cf6f70c9139c7ce1c33))
* **app:** the remaining controls show keyboard focus on their own surface ([589ace7](https://github.com/cevi/conveniat-webpage/commit/589ace78b2d9733a8b56442dd98a176db5cec9ad))
* **app:** the status bar height comes from the app when the WebView has none ([6254cc3](https://github.com/cevi/conveniat-webpage/commit/6254cc3b2c5c8ba2b2e273c46652d04ee150998c))
* **chat:** add-participants and QR sheets keep their height while content changes ([831893e](https://github.com/cevi/conveniat-webpage/commit/831893e2c7c5bddebc7efe89dd9aefebdbcc2e1b))
* **chat:** add-participants and QR sheets keep their height while content changes ([831670e](https://github.com/cevi/conveniat-webpage/commit/831670eecaa90f11995750e1f069e8cd488178bb))
* **chat:** back arrow returns to the list through the history ([dd210bc](https://github.com/cevi/conveniat-webpage/commit/dd210bcc8294df8194c9600abb47093a64bc26ec))
* **chat:** back arrow returns to the list through the history ([73e1c10](https://github.com/cevi/conveniat-webpage/commit/73e1c1036143c9099b381d82fb6381e0660b1f53))
* **chat:** chat list opens at the top on a phone ([75d8053](https://github.com/cevi/conveniat-webpage/commit/75d80539441927417d4a8341e88256e66b8eb78a))
* **chat:** chat list opens at the top on a phone ([4a797cd](https://github.com/cevi/conveniat-webpage/commit/4a797cdca3e79acaffc31af5e9b6106fccea49c4))
* **cms:** blocks inside tabs line up with the tab bar ([6ae1d42](https://github.com/cevi/conveniat-webpage/commit/6ae1d42768460863d0198584a34715ea1ae5717e))
* **cms:** blocks inside tabs line up with the tab bar ([ee20628](https://github.com/cevi/conveniat-webpage/commit/ee20628863a79ab571251a73819504af14179b55)), closes [#1161](https://github.com/cevi/conveniat-webpage/issues/1161)
* **cms:** run one-off data fixups once as Payload migrations ([94127cb](https://github.com/cevi/conveniat-webpage/commit/94127cbfe226124c85471f9b2e61be9c9b5774b5))
* **dev:** the dev container stops on a Postgres without migration history ([c83a903](https://github.com/cevi/conveniat-webpage/commit/c83a903c3bab597def9b70411de3429ce6fb8cd8))
* **footer:** link row wraps instead of scrolling small phones sideways ([827a5dd](https://github.com/cevi/conveniat-webpage/commit/827a5dd7a504f8e0da6572c71129c31cb66584ea))
* **footer:** link row wraps instead of scrolling small phones sideways ([fb4b918](https://github.com/cevi/conveniat-webpage/commit/fb4b91844db2d0c6146aab6d4dc7f7b735152c4e))
* **footer:** long words hyphenate instead of overflowing ([1b2f618](https://github.com/cevi/conveniat-webpage/commit/1b2f6182c26ea7d67c27426287fe8e530b6890ba))
* **footer:** YouTube icon no longer cut off at some scales ([0fa0446](https://github.com/cevi/conveniat-webpage/commit/0fa044616a1cde5f6571bfe5e1d5cc6e4ada87db))
* **footer:** YouTube icon no longer cut off at some scales ([4d19ee9](https://github.com/cevi/conveniat-webpage/commit/4d19ee9e2b5382ccea55eb274e5266493de1b849)), closes [#622](https://github.com/cevi/conveniat-webpage/issues/622)
* **form:** an error goes away as soon as the field is valid ([cd305f9](https://github.com/cevi/conveniat-webpage/commit/cd305f9fdff2d2a54beff198679bd557599bf60b))
* **form:** an error goes away as soon as the field is valid ([0d26a65](https://github.com/cevi/conveniat-webpage/commit/0d26a655023a3b9afbda73e28579ff1b14ae4758))
* **form:** choices show keyboard focus like rows and cards, never after a tap ([dc9968e](https://github.com/cevi/conveniat-webpage/commit/dc9968ef006b21e657e805a312d07b3742933827))
* **form:** choices show keyboard focus like rows and cards, never after a tap ([3db8d34](https://github.com/cevi/conveniat-webpage/commit/3db8d34473c9a29e9c54cf1445374e038560348f))
* **forms:** an empty dropdown asks in the reader's language ([15acf7b](https://github.com/cevi/conveniat-webpage/commit/15acf7bd434959c5c1147a92ccb7a29434e6b66a))
* **forms:** an empty dropdown asks in the reader's language ([43c6952](https://github.com/cevi/conveniat-webpage/commit/43c6952c1fe7f4f5d4cde6128421e0c05485614c))
* **forms:** the email editor of a form knows bullet lists ([fb61281](https://github.com/cevi/conveniat-webpage/commit/fb6128181adeebe99218abd72dac7856eb9e8be0))
* **forms:** the email editor of a form knows bullet lists ([8740abd](https://github.com/cevi/conveniat-webpage/commit/8740abd6420a22a582c6e8fa4fe2ed35e5922ea5))
* **map:** place names follow the language of the map ([26e1dd5](https://github.com/cevi/conveniat-webpage/commit/26e1dd5eeec9ac37c5304d1cff922328f9c0bf89))
* **map:** place names follow the language of the map ([0defc10](https://github.com/cevi/conveniat-webpage/commit/0defc100a4a3cfd05111e90d787a2c16080f0fec))
* **map:** search ends when the map page is left ([d492297](https://github.com/cevi/conveniat-webpage/commit/d492297022aed527a5e8b9c882e625f80c979294))
* **map:** search ends when the map page is left ([e1367b7](https://github.com/cevi/conveniat-webpage/commit/e1367b706e2b3a779bcae21743d8a5176532dd30))
* **onboarding:** text and buttons follow the app's design language ([1e5e2c0](https://github.com/cevi/conveniat-webpage/commit/1e5e2c0cc0676d59841ed9b731e0e0183c989800))
* **onboarding:** text and buttons follow the app's design language ([cfa2e28](https://github.com/cevi/conveniat-webpage/commit/cfa2e286d6e4837a2bdb192501dbb1dadcc0855e))
* **pages:** restricted CMS pages answer 401 and 403 ([68b8688](https://github.com/cevi/conveniat-webpage/commit/68b8688cc2e2e9a8071ba016b25256be6ab573f6))
* **pages:** restricted CMS pages answer 401 and 403 ([c529f50](https://github.com/cevi/conveniat-webpage/commit/c529f500b0e1e269b3eb162ff1306a0372a9ad9c)), closes [#702](https://github.com/cevi/conveniat-webpage/issues/702)
* **status:** answer 503 until Payload initialized and Postgres answered ([8b0ed73](https://github.com/cevi/conveniat-webpage/commit/8b0ed7370c60d81914c2cdb0b96d3705d0206d23))
* **status:** fail only on a failed initialization, not a slow one ([9055bd3](https://github.com/cevi/conveniat-webpage/commit/9055bd3405cb3061a7b248aad5dabdbe8321f50c))


### Performance

* **cms:** repair the Höfe of the users nightly, not on every boot ([26df4c4](https://github.com/cevi/conveniat-webpage/commit/26df4c4de77b9585368a2566a8234438aa13c669))

## [1.43.0](https://github.com/cevi/conveniat-webpage/compare/v1.42.1...v1.43.0) (2026-11-01)


### Features

* **besuchstag:** every registration gets a number per Hof ([643e74e](https://github.com/cevi/conveniat-webpage/commit/643e74e95feb68cc7cfb45addcf1a40fcc0899f1))
* **besuchstag:** registration with places per day and a visitor list ([68f265e](https://github.com/cevi/conveniat-webpage/commit/68f265ef473f8bbff70b22bcd397ee040a040f5f))
* **besuchstag:** registration with places per day and a visitor list ([4a21b3c](https://github.com/cevi/conveniat-webpage/commit/4a21b3cc566d2ab97960a58837830419d059fe07))
* **chat:** point desktop browsers to the app on the phone ([4a5b71d](https://github.com/cevi/conveniat-webpage/commit/4a5b71d2307570d0f25af0bb3f6e7cb95fc7f22a))
* **chat:** point desktop browsers to the app on the phone ([a6c7e31](https://github.com/cevi/conveniat-webpage/commit/a6c7e31b9168440a206a43fb512f9936eac68002))
* **email:** official signature as {{signatur}} and an HTML and text part for every mail ([239ef1b](https://github.com/cevi/conveniat-webpage/commit/239ef1ba1f28c6339a2128180ca1fa9feb920108))
* **email:** official signature as {{signatur}} and an HTML and text part for every mail ([d295a9d](https://github.com/cevi/conveniat-webpage/commit/d295a9d1e4218124f007d529dd5da6103ecf54d3))
* **schedule:** a schedule entry's description can embed a YouTube video ([56f0780](https://github.com/cevi/conveniat-webpage/commit/56f07807108957eab672a9bdebe3229da36f3b7a))
* **schedule:** a schedule entry's description can embed a YouTube video ([21bd6b5](https://github.com/cevi/conveniat-webpage/commit/21bd6b5c18afdea178c23f3f28391c28d9870348))


### Bug Fixes

* **app:** buttons show keyboard focus on their own surface ([bd9d729](https://github.com/cevi/conveniat-webpage/commit/bd9d729adeccf01e0206272e0a5c4de3aa77882c))
* **app:** content starts below the desktop header, also with a larger font ([45be789](https://github.com/cevi/conveniat-webpage/commit/45be789c16974ac49598c36498e9f26d9b228c9e))
* **app:** content starts below the desktop header, also with a larger font ([e1624c4](https://github.com/cevi/conveniat-webpage/commit/e1624c4265403bcc0e5d4590ed3d577bb29327bc))
* **app:** keyboard focus on rows, buttons and closed sheets ([6f357e9](https://github.com/cevi/conveniat-webpage/commit/6f357e9f9d6f87066fb46cd96ad2f377704f0626))
* **app:** keyboard focus on rows, red actions and closed sheets ([19b7f37](https://github.com/cevi/conveniat-webpage/commit/19b7f378406407d4655d3a5c5e4be11e6e8de6ba))
* **app:** the header leaves room for the status bar ([4f26f90](https://github.com/cevi/conveniat-webpage/commit/4f26f905765989938fed26f178c344cd5974c4d0))
* **app:** the header leaves room for the status bar ([414134a](https://github.com/cevi/conveniat-webpage/commit/414134acef153b153cd5d6a009053f060d24c40a))
* **chat:** contact rows line up with the chat rows on desktop ([e3bdb2f](https://github.com/cevi/conveniat-webpage/commit/e3bdb2fef07b758ed39aeb774ba9cf13a4ee3c50))
* **chat:** contact rows line up with the chat rows on desktop ([b889295](https://github.com/cevi/conveniat-webpage/commit/b8892952343d8fe61fb23597cd12e428912bac3a))
* **chat:** read ticks differ by shape, not by colour ([07ae982](https://github.com/cevi/conveniat-webpage/commit/07ae982b7ac8ded6454417b43f10e6ee91a4a171))
* **chat:** read ticks differ by shape, not by colour ([71ce06f](https://github.com/cevi/conveniat-webpage/commit/71ce06f043d86c1087fcb04f4b430c266ad0aae5))
* **header:** menu joins the header below the preview banner ([79e6c4d](https://github.com/cevi/conveniat-webpage/commit/79e6c4d61c02fb81c019f7c216e66bf133d23385))
* **header:** menu joins the header below the preview banner ([50440c8](https://github.com/cevi/conveniat-webpage/commit/50440c8c7cd5f6ab4089920104aee7c9c8a1fa35))
* **menu:** mark only the current page, in light green ([2567f55](https://github.com/cevi/conveniat-webpage/commit/2567f55691b6e01b630beae4922f449885212fc2))
* **menu:** mark only the current page, in light green ([a21f530](https://github.com/cevi/conveniat-webpage/commit/a21f5305c20676647d79542577e674422e00f960))
* **ui:** bottom sheets stay above the on-screen keyboard ([b0f788a](https://github.com/cevi/conveniat-webpage/commit/b0f788a074b3056a8efa49a1afd9c435dec5e480))


### Performance

* **chat:** a chat opens at once, without a spinner flash, a jump or a skeleton header ([97e3f0d](https://github.com/cevi/conveniat-webpage/commit/97e3f0d41c14b633fafff00941ce2dcf4edb3a42))
* **chat:** a chat opens with its name and picture from the chat list ([b33749b](https://github.com/cevi/conveniat-webpage/commit/b33749ba68c7c5e914b58b8af28b5cc550f7b4b2))
* **chat:** a chat opens without a spinner flash, a jump or a false empty state ([1df16fb](https://github.com/cevi/conveniat-webpage/commit/1df16fb878c9a1396e77f12efe980255474823d4))
* **chat:** back to the chat list without a spinner flash ([602fa28](https://github.com/cevi/conveniat-webpage/commit/602fa281c8167ac3c50b22d283006d2d034ad421))
* **chat:** back to the chat list without a spinner flash ([d692c0c](https://github.com/cevi/conveniat-webpage/commit/d692c0c3fa65db3af6b329afd3f16c4ca602f0a1))

## [1.42.1](https://github.com/cevi/conveniat-webpage/compare/v1.42.0...v1.42.1) (2026-11-01)


### Bug Fixes

* **cms:** serve drafts only to those who may edit them ([43514e9](https://github.com/cevi/conveniat-webpage/commit/43514e9763b6b97789c54ec605b92bdeccc0d6f7))
* **cms:** serve drafts only to those who may edit them ([ee83906](https://github.com/cevi/conveniat-webpage/commit/ee8390624e3acc39ec1f82d836a75316fb83136a))
* **emergency:** list only published emergency cards over the API ([f13c134](https://github.com/cevi/conveniat-webpage/commit/f13c13437fb0c2c342750d260d69b99d77f84451))
* **emergency:** list only published emergency cards over the API ([9aebdd9](https://github.com/cevi/conveniat-webpage/commit/9aebdd9914382f4a38548dd0ce522ee483c58186))
* **mcp:** run every key as its full user, groups included ([2756905](https://github.com/cevi/conveniat-webpage/commit/27569055bfcddc3965a03181ae631f366bab1158))
* **mcp:** run every key as its full user, groups included ([ec92904](https://github.com/cevi/conveniat-webpage/commit/ec929040826adce39a60c1dd101f69d54068b094))

## [1.42.0](https://github.com/cevi/conveniat-webpage/compare/v1.41.4...v1.42.0) (2026-10-31)


### Features

* **app:** desktop layout with the website's header, a tab rail and a chat split view ([d77531c](https://github.com/cevi/conveniat-webpage/commit/d77531c1b22ae69443956e41cb3e6ec333559955))
* **app:** desktop layout with the website's header, a tab rail and a chat split view ([138fe03](https://github.com/cevi/conveniat-webpage/commit/138fe03b089285af9db6791acc5ff54b59aca121))
* **chat:** chat search suggests contacts to start a chat with ([74c5d04](https://github.com/cevi/conveniat-webpage/commit/74c5d0434a54535155c04ee48d5ad922107e8ac4))
* **chat:** chat search suggests contacts to start a chat with ([eb33804](https://github.com/cevi/conveniat-webpage/commit/eb3380402076b255ad830f8658909ea288992c48))
* **chat:** limit the contact list of test accounts ([dded588](https://github.com/cevi/conveniat-webpage/commit/dded588d280f16df9deca5de82c99c49f1d7c7cc))
* **chat:** limit the contact list of test accounts ([a091b06](https://github.com/cevi/conveniat-webpage/commit/a091b067c08bd3fecea326f41e93c3ecbb825d5b))
* **cms:** explain the address book on the Funktionen page ([be72244](https://github.com/cevi/conveniat-webpage/commit/be72244adbcb4d21312b35ffb7315f975942a5b0))
* **cms:** explain the address book on the Funktionen page ([dce8d3c](https://github.com/cevi/conveniat-webpage/commit/dce8d3c62a6c734ccc713ecdb15a9bf147a172b3))
* **cms:** file download block lists several files in groups ([b08ed3b](https://github.com/cevi/conveniat-webpage/commit/b08ed3b0813d5ba986a83d417dd02c147785591f))
* **cms:** file download block lists several files in groups ([82d18f9](https://github.com/cevi/conveniat-webpage/commit/82d18f951136549b4ce98a6b67e84866e0420552))
* **cms:** live preview of the App Landing Page as the app's Home ([31b22a2](https://github.com/cevi/conveniat-webpage/commit/31b22a25bfe3861eb3ba0a6355bd7fecf48f4311))
* **cms:** live preview of the App Landing Page as the app's Home ([c24bf86](https://github.com/cevi/conveniat-webpage/commit/c24bf86c499a6da61ddf7dd188f1643cdfdab95e))
* **cms:** name test accounts in the address book hint ([95c896c](https://github.com/cevi/conveniat-webpage/commit/95c896c53943f07e2e1436bd97890a3ff422ff4c))
* **cms:** pick a link target from Payload's list drawer ([cdab13a](https://github.com/cevi/conveniat-webpage/commit/cdab13ae2405ffc86675d355ba9cdcbdce02c566))
* **cms:** pick a link target from Payload's list drawer ([9b12653](https://github.com/cevi/conveniat-webpage/commit/9b126532092881b90bfe9189b6a91102674e94a3))
* **cms:** show the address book rules as a table like the access overview ([01d5817](https://github.com/cevi/conveniat-webpage/commit/01d5817c66642844419486838695000189c6cf35))
* **cms:** sort and filter users by admin panel access ([4d7fe0b](https://github.com/cevi/conveniat-webpage/commit/4d7fe0bd2e4b75bdef469157169e9b93ef0e4434))
* **cms:** sort and filter users by admin panel access ([f51bc21](https://github.com/cevi/conveniat-webpage/commit/f51bc2187002a92c53641d3dbd8f360b58fb606b))
* **cms:** the landing page preview opens at a phone size ([b057bfb](https://github.com/cevi/conveniat-webpage/commit/b057bfbb9df0c74d0f2328fcf7ca93de3db2cb10))
* **menu:** bolder menu typography without the dots ([031e2ab](https://github.com/cevi/conveniat-webpage/commit/031e2abafd6de30fd6cd3bfc1deea94314f6f71e))
* **menu:** pin entries to the header bar and open the whole menu below it ([43b498d](https://github.com/cevi/conveniat-webpage/commit/43b498d643fe9ce874478e51a959d09ca12aadc4))
* **menu:** pin entries to the header bar and open the whole menu below it ([96c90e5](https://github.com/cevi/conveniat-webpage/commit/96c90e568f5d0caea88bb334090d544a0b5ff267)), closes [#1479](https://github.com/cevi/conveniat-webpage/issues/1479)
* **menu:** preview the header global like a page, in the live preview ([2c2b925](https://github.com/cevi/conveniat-webpage/commit/2c2b925374bcf1c7f9062de584bdd335edfd8347))


### Bug Fixes

* a CMS path without a page answers 404 ([50682ea](https://github.com/cevi/conveniat-webpage/commit/50682eac17fbecb40dab25c2c516a3158d6a5b02))
* a CMS path without a page answers 404 ([0d0c2d7](https://github.com/cevi/conveniat-webpage/commit/0d0c2d7088291543ada28d49538556537291334b))
* a missing file at the root answers 404 ([ac34fb1](https://github.com/cevi/conveniat-webpage/commit/ac34fb17eb19771ce4a8b657ddf504a43144b2d0))
* a missing file at the root answers 404 ([cca6778](https://github.com/cevi/conveniat-webpage/commit/cca6778dd191931bdb09150492e70e93eb9ff5d7))
* **admin:** readable dashboard banner buttons in dark mode ([b2b93b0](https://github.com/cevi/conveniat-webpage/commit/b2b93b03be000c6c7d3519420f14e31875e64977))
* **admin:** readable dashboard banner buttons in dark mode ([ebdd388](https://github.com/cevi/conveniat-webpage/commit/ebdd388e502a8a7d0fd4eca769eaed455980e172))
* an unpublished page answers 404 right away ([e5d9d4f](https://github.com/cevi/conveniat-webpage/commit/e5d9d4f4486047c777166b6390781657fd8a3603))
* an unpublished page answers 404 right away ([866927e](https://github.com/cevi/conveniat-webpage/commit/866927ecad351709f2bd6dee6f975d134280c141))
* **app:** app pages clear the logo on the website ([35eae3d](https://github.com/cevi/conveniat-webpage/commit/35eae3d35d1dbce8261b82a3e39c05371de64282))
* **app:** app pages start below the logo on the website ([01b04ec](https://github.com/cevi/conveniat-webpage/commit/01b04ecff247d1d2bafabf2a6d2da07715bcff4f))
* **app:** mount the client providers once on app pages ([a9059b0](https://github.com/cevi/conveniat-webpage/commit/a9059b0600a741907186dc4840aedb43507996d8))
* **app:** mount the client providers once on app pages ([d71e9c6](https://github.com/cevi/conveniat-webpage/commit/d71e9c6ade31c64e9dc5e1086dd0e3b7a12aaf1c))
* **app:** pages are server-rendered again ([32a40b7](https://github.com/cevi/conveniat-webpage/commit/32a40b7e5f84b264b0d770f9b9def6e2d95be5b6))
* **app:** pages are server-rendered again ([733670b](https://github.com/cevi/conveniat-webpage/commit/733670b6adacf1e7389eb99ee11433d2b1b0cd65)), closes [#1716](https://github.com/cevi/conveniat-webpage/issues/1716)
* **app:** server and browser agree on the emergency fallback and the app footer ([ea53ebb](https://github.com/cevi/conveniat-webpage/commit/ea53ebb0a24b7f3566575a64d0365fcfe03c58b8)), closes [#1716](https://github.com/cevi/conveniat-webpage/issues/1716)
* **app:** stored rows hook accepts Zod-backed collections ([dbc3e2f](https://github.com/cevi/conveniat-webpage/commit/dbc3e2f3ad70b777f3e5785d64d62d2db3b70911))
* **app:** the stored programme no longer breaks hydration ([cbe8ac0](https://github.com/cevi/conveniat-webpage/commit/cbe8ac0eb6d4c45a0a12e4e2070e057ff4ea3889))
* **app:** the stored programme no longer breaks hydration ([dd9bbf4](https://github.com/cevi/conveniat-webpage/commit/dd9bbf4b4657110194c0b6b1befba7d355930e90))
* **app:** white band under the logo, the Karte reaching up to the header ([2437fac](https://github.com/cevi/conveniat-webpage/commit/2437fac3a94f77af22a0ee7fdffe71a21c47bdab))
* **chat:** search clears when you come back to the chat list ([1968cea](https://github.com/cevi/conveniat-webpage/commit/1968ceac3e5f0b2b52946b795f905b333992577f))
* **chat:** search clears when you come back to the chat list ([4404444](https://github.com/cevi/conveniat-webpage/commit/440444442de44abb7d3d292a5257be208b023978))
* **chat:** the QR scanner says clearly when a code is not a chat code ([ba723a6](https://github.com/cevi/conveniat-webpage/commit/ba723a6db028043084cd6159ac0babdf7f350d43))
* **chat:** the QR scanner says clearly when a code is not a chat code ([6d4c587](https://github.com/cevi/conveniat-webpage/commit/6d4c587f8860857571a688f22a3ceef5d88ff294))
* **cms:** a file above the upload limit gets a clear message in the editor's language ([ae0d6d7](https://github.com/cevi/conveniat-webpage/commit/ae0d6d7c5888502d4064ebc5748e2e76db98fd1f))
* **cms:** a PWA settings edit flushes the cached manifest ([97ff853](https://github.com/cevi/conveniat-webpage/commit/97ff8533cec3561b087a6e2a242703bf244805e7))
* **cms:** a PWA settings edit flushes the cached manifest ([5803c44](https://github.com/cevi/conveniat-webpage/commit/5803c44798ed554fae23a9df71052e9ebe45fe5f)), closes [#2159](https://github.com/cevi/conveniat-webpage/issues/2159)
* **cms:** editors can upload files up to 100 MB ([26cf28e](https://github.com/cevi/conveniat-webpage/commit/26cf28e3275e3a13e48f46ccc6628ac4c183eb5b))
* **cms:** editors can upload files up to 100 MB, with a clear message above it ([744118e](https://github.com/cevi/conveniat-webpage/commit/744118ea3c1f1de49e7a96f26319050d0f41cfe0))
* **cms:** flush the cache when a document is deleted for good ([df9890f](https://github.com/cevi/conveniat-webpage/commit/df9890f93a38f9d950ef74dee9c7c7e87c4ffff7))
* **cms:** flush the cache when a document is deleted for good ([aecbc3c](https://github.com/cevi/conveniat-webpage/commit/aecbc3c781d372f465a23de8ebaffb68dbaa9da9))
* **cms:** flush the cache when a timeline category is deleted ([b839d25](https://github.com/cevi/conveniat-webpage/commit/b839d25dc6038fe74542dbf9210ea4b59b1923f7))
* **cms:** flush the cache when a timeline category is deleted ([8711d09](https://github.com/cevi/conveniat-webpage/commit/8711d09ecfbeff78396c612f8b1dc376b9a167c1))
* **cms:** localize the link field and the name of the header global ([c5517f7](https://github.com/cevi/conveniat-webpage/commit/c5517f71a866ceb16199687e8dfc8d888557bc55))
* **cms:** pages and blog posts can be picked in link fields again ([76d3a77](https://github.com/cevi/conveniat-webpage/commit/76d3a77ed3ddd0a3a1b5d9896d00ed0e7daaefce))
* **cms:** pages and blog posts can be picked in link fields again ([7bec705](https://github.com/cevi/conveniat-webpage/commit/7bec705a22e29f846d540b82f2c132fa22515a9a))
* **emergency:** flush cached alert settings on save ([3871860](https://github.com/cevi/conveniat-webpage/commit/3871860e617b006558da9bfac1bb23cc926ba322))
* **emergency:** flush cached alert settings on save ([81c0d45](https://github.com/cevi/conveniat-webpage/commit/81c0d45e11c666b3a47ce4b7ac06d2f8fbacbc5b))
* **header:** page title clears the logo on the website ([f0a323c](https://github.com/cevi/conveniat-webpage/commit/f0a323caf4a0c3476a1d2ca91feafb6b7c21fbb8))
* **i18n:** client components render the locale of the route on the server ([d2a4693](https://github.com/cevi/conveniat-webpage/commit/d2a46938f966fed765fc8da1d87c7ff19853abb1)), closes [#1716](https://github.com/cevi/conveniat-webpage/issues/1716)
* **menu:** centre the pin in the pinned row label ([204ac91](https://github.com/cevi/conveniat-webpage/commit/204ac91e0622b83b6aa37df7de2d9e04a3d8010a))
* **offline:** settings keep showing a finished download as on ([c8195d6](https://github.com/cevi/conveniat-webpage/commit/c8195d6b7735a34879df4f4014d958269a2db016))
* **offline:** settings keep showing a finished download as on ([078bfad](https://github.com/cevi/conveniat-webpage/commit/078bfad80b8a0f7b816b36351960bc2ce390f840))
* **seed:** skip the Hof dashboard when its feature flag is off ([a4dd23d](https://github.com/cevi/conveniat-webpage/commit/a4dd23d4b6586498fb8954db6743df6843c851de))
* **seed:** skip the Hof dashboard when its feature flag is off ([feba1db](https://github.com/cevi/conveniat-webpage/commit/feba1db5d33c78a0fcc876a97523a29580803937))
* **seo:** correct language and canonical links on CMS pages ([d436a52](https://github.com/cevi/conveniat-webpage/commit/d436a525a78baab82b86afa19972c64fb42f6abf))
* **seo:** correct language and canonical links on CMS pages ([8cb8961](https://github.com/cevi/conveniat-webpage/commit/8cb8961c87afb22466750d4cb101416b01a5e100))
* **sw:** stop precaching the PDF font as an HTML page ([f188f01](https://github.com/cevi/conveniat-webpage/commit/f188f01a25a4111d8ac577e789e3787688b61dbe))
* **sw:** stop precaching the PDF font as an HTML page ([c872994](https://github.com/cevi/conveniat-webpage/commit/c8729947e5c88b3d2d8722ce2eae427ea5158dc3))
* **sw:** the image cache never stores or serves an HTML page ([4787276](https://github.com/cevi/conveniat-webpage/commit/47872762ea28a8d9440fc26992656b9b1ac5a50b))
* **sw:** the image cache never stores or serves an HTML page ([076da03](https://github.com/cevi/conveniat-webpage/commit/076da0381eb14da2b684b59f1cd69b6272207f1d))
* the 404 check never holds up a request ([7d44acd](https://github.com/cevi/conveniat-webpage/commit/7d44acd25c10f6cc7f9ca8eb41fc2522c2d875d7))

## [1.41.4](https://github.com/cevi/conveniat-webpage/compare/v1.41.3...v1.41.4) (2026-10-30)


### Bug Fixes

* 2223 ([f4bc219](https://github.com/cevi/conveniat-webpage/commit/f4bc219eff84967f28a0caf1b06903a8b0d0864f))
* **qr:** scan with jsQR where the browser has no BarcodeDetector ([371cc2b](https://github.com/cevi/conveniat-webpage/commit/371cc2bc4cbea4af459ec2fb451a7d7fb46d600a))
* **qr:** scan with jsQR where the browser has no BarcodeDetector ([1216784](https://github.com/cevi/conveniat-webpage/commit/12167845dfa93f77f34b70a4d7da16cdda991a7f)), closes [#2344](https://github.com/cevi/conveniat-webpage/issues/2344)


### Dependencies

* **deps:** bump zod ([81f313d](https://github.com/cevi/conveniat-webpage/commit/81f313db90f9e1525fe8ae9052c800a5b25837e3))
* **deps:** bump zod to 4.6.6 and migrate to the zod 4 API ([7cdd1fc](https://github.com/cevi/conveniat-webpage/commit/7cdd1fcb93445e1d20ad947ea47eb6c4481d4154))
* **deps:** migrate to the zod 4 API ([3172671](https://github.com/cevi/conveniat-webpage/commit/31726719e0d22b8bfdada5161a6dfe061677489f))
* **deps:** use the zod 4 error param on two remaining refines ([89cb3eb](https://github.com/cevi/conveniat-webpage/commit/89cb3eb0d8da272e9447bed5b325cca446c10f48))

## [1.41.3](https://github.com/cevi/conveniat-webpage/compare/v1.41.2...v1.41.3) (2026-10-24)


### Bug Fixes

* **chat:** back gesture closes the full-screen image, not the chat ([22aca22](https://github.com/cevi/conveniat-webpage/commit/22aca224e16caa6e1100934ce1229628a925e517))
* **chat:** back gesture closes the full-screen image, which now uses the page surface ([19a032f](https://github.com/cevi/conveniat-webpage/commit/19a032fd00f351076d74e1ed9f7a9546314b9bff))
* **chat:** show the full-screen image on the page surface, not black ([16e26dd](https://github.com/cevi/conveniat-webpage/commit/16e26dda806f492175be607b3b29cc8e9d4006d2))
* **logging:** log lines no longer abort a page prerender ([89bee43](https://github.com/cevi/conveniat-webpage/commit/89bee439e6794ae045aee61c9be61095c9e8eebb))

## [1.41.2](https://github.com/cevi/conveniat-webpage/compare/v1.41.1...v1.41.2) (2026-10-22)


### Bug Fixes

* client navigation between CMS pages shows the page, not the homepage ([94f5af4](https://github.com/cevi/conveniat-webpage/commit/94f5af402237997cef6164e60f48320e1ea46884))
* client navigation between CMS pages shows the page, not the homepage ([8d0dfe9](https://github.com/cevi/conveniat-webpage/commit/8d0dfe91adbee9657cff135a8f8532fea5bc031f))

## [1.41.1](https://github.com/cevi/conveniat-webpage/compare/v1.41.0...v1.41.1) (2026-10-22)


### Bug Fixes

* **docker:** bump Node to 24.22 for the October 2026 security release ([879eba3](https://github.com/cevi/conveniat-webpage/commit/879eba3a36b80dbd53b83b33f111c9ebd252e1a4))
* **docker:** bump Node to 24.22 for the October 2026 security release ([edf11e8](https://github.com/cevi/conveniat-webpage/commit/edf11e8e63df05aab24a607e9d8a42b836083772))

## [1.41.0](https://github.com/cevi/conveniat-webpage/compare/v1.40.0...v1.41.0) (2026-10-22)


### Features

* **app:** one design language across the app ([467d781](https://github.com/cevi/conveniat-webpage/commit/467d781b0d7f527baaa3a5230fe8cffa3c144d1f))
* **chat:** delete own messages for everyone, and read the chat's state from the server ([c2f016e](https://github.com/cevi/conveniat-webpage/commit/c2f016e85d93dea7ee8c478644ed5262ac823b0f))
* **ui:** a read token for the double tick ([2ac7d03](https://github.com/cevi/conveniat-webpage/commit/2ac7d03df06487979975649c09bade390b169d25))
* **ui:** plain and danger button variants, the website's ghost hover stays on the website ([9749647](https://github.com/cevi/conveniat-webpage/commit/9749647cb94c9f2d736a84ebac7f82ac949fb60d))


### Bug Fixes

* **app:** Home builds again, its programme read waits for the provider instead of throwing ([d07a544](https://github.com/cevi/conveniat-webpage/commit/d07a5445cd66ccc7309071109de1347a63427eb4))
* **app:** the day arrows, star, search clear and linked fact rows get the app's hover ([6d91b02](https://github.com/cevi/conveniat-webpage/commit/6d91b02794ae7fcd7414ef12718ed668246c7614))
* **app:** the error screen is an empty state like the 404 ([d19f110](https://github.com/cevi/conveniat-webpage/commit/d19f11091e5a46b7d7b79de6036f611f2793159d))
* **app:** the menu button shows the keyboard focus ring ([c4582ee](https://github.com/cevi/conveniat-webpage/commit/c4582eea63d1aa03f8cff67f225d4f4a27f76abe))
* **chat:** adding people to a group picks them as Neue Gruppe does, the chosen ones in the footer ([6a8411b](https://github.com/cevi/conveniat-webpage/commit/6a8411b36bcd31815bcc1e8da929d8ba8cf78e78))
* **chat:** emergency questions and answers take the app's look, the number a red call link ([e247183](https://github.com/cevi/conveniat-webpage/commit/e247183775ce74d9bbda537dcd0a7b6c97b2af76))
* **chat:** hover, radii and error colours of the chat list, QR sheet and details; drop the unused ChatDialog ([ed83bc0](https://github.com/cevi/conveniat-webpage/commit/ed83bc06618c98c249237c71c4dfdca3b42e8fb5))
* **chat:** the conversation's notices, send button and empty states follow the app's language ([38fb7e4](https://github.com/cevi/conveniat-webpage/commit/38fb7e4a783abcca7818697e1aa137d625551eaa))
* **chat:** the read ticks take the read colour token ([dd6ce33](https://github.com/cevi/conveniat-webpage/commit/dd6ce334cb775ba996ef44ec09160277fe7c796b))
* **emergency:** danger tokens, section labels without colons, one skeleton for page and route ([43ceddc](https://github.com/cevi/conveniat-webpage/commit/43ceddc5cb3d1db2951aacdb927b827c9357af34))
* **home:** the notice has its icon, the tiles wait for the session instead of reflowing ([8db0ea7](https://github.com/cevi/conveniat-webpage/commit/8db0ea70efd174bd59624169269d37712eafab6f))
* **map:** the Karte's search, sheet and loading speak the app's design language ([db8b40b](https://github.com/cevi/conveniat-webpage/commit/db8b40be0949c13ae2f5e9237b0b9728234b9f0f))
* **map:** the offline banner no longer covers the map's search ([aba1c84](https://github.com/cevi/conveniat-webpage/commit/aba1c848627731eb945586561ddab65e18f91b50))
* **offline:** the offline download includes the own Quartier, leader access and reminders ([83e636b](https://github.com/cevi/conveniat-webpage/commit/83e636b0b3c98ccdfd3c321024594b204dd148fa))
* **schedule:** a block's page lists Quartiere, slots and organisers as the rest of the app does ([0c9aec4](https://github.com/cevi/conveniat-webpage/commit/0c9aec488181af4ccab2c5758652e6c093055470))
* **schedule:** leaving a block or a shift is red, and tabs and attachments show hover ([c965e81](https://github.com/cevi/conveniat-webpage/commit/c965e812a93eb47bd7a5c7c4b94eeff748e3d78d))
* **schedule:** taking the star off a card asks about the reminder, as the block's page does ([490a7c8](https://github.com/cevi/conveniat-webpage/commit/490a7c81141c08c9bb9064ea44eb5d7c7412b66e))
* **schedule:** the block editor's text field takes the app's frame and speaks three languages ([57b2f5c](https://github.com/cevi/conveniat-webpage/commit/57b2f5c39bb0ae41a4530f34c97ae82e3bb57522))
* **schedule:** the first and last day of the strip show their whole focus ring ([f7f8a33](https://github.com/cevi/conveniat-webpage/commit/f7f8a3385075c5d3fd55907f3b8bd04a12d58ddb))
* **schedule:** the header's search and filter are there while Programm and Schichteinsätze load ([d7289a8](https://github.com/cevi/conveniat-webpage/commit/d7289a8d9ac1ad689f0fd82259f545b7e5724db6))
* **schedule:** the loading screens take the header icons from a server module ([98fdc88](https://github.com/cevi/conveniat-webpage/commit/98fdc88c0a6e8a89debe5f86a324dbc30a98a84a))
* **settings:** the Quartier shows its house, the push row keeps its height ([98fd347](https://github.com/cevi/conveniat-webpage/commit/98fd347cf2c3cfbffdef039efb28883dc4471ce9))


### Performance

* **chat:** a chat opens from the shell every chat shares, not behind the list's skeleton ([8bc8b48](https://github.com/cevi/conveniat-webpage/commit/8bc8b48cb0564e5759f80c087f02f94f1eb8941e))
* **schedule:** a block opens on the Programm page itself, without waiting for the server ([e30365a](https://github.com/cevi/conveniat-webpage/commit/e30365a9f78ed157122cc979a9ad3787108ef01d))

## [1.40.0](https://github.com/cevi/conveniat-webpage/compare/v1.39.0...v1.40.0) (2026-10-21)


### Features

* **billing:** flag billed rows only for bill-relevant changes and allow closing a review ([59ad38e](https://github.com/cevi/conveniat-webpage/commit/59ad38e8d54f886254597307a716b3242a1c0bfd))
* **billing:** flag billed rows only for bill-relevant changes and allow closing a review ([3bc05f5](https://github.com/cevi/conveniat-webpage/commit/3bc05f52810d3bcfdaf6c2d9ef3fb844b561da61))


### Bug Fixes

* **billing:** label the bill's assigned payments «Buchungen» ([34c5cd2](https://github.com/cevi/conveniat-webpage/commit/34c5cd2f6348f86fc4d108fcde6c1165ac796674))
* **billing:** label the bill's assigned payments «Buchungen» ([911e477](https://github.com/cevi/conveniat-webpage/commit/911e4776ac78a43a5e222c24db8495f26e1d3fe0))

## [1.39.0](https://github.com/cevi/conveniat-webpage/compare/v1.38.0...v1.39.0) (2026-10-21)


### Features

* **billing:** sync history runs read as ordinary lines ([38cb87d](https://github.com/cevi/conveniat-webpage/commit/38cb87d6cf5a840bbc8f42648c8978adf6355129))
* **billing:** tabs and actions on the Rechnungsverwaltung edit view ([262dd81](https://github.com/cevi/conveniat-webpage/commit/262dd817b36690b347e10600fc1d7dcf418e4e56))


### Bug Fixes

* **admin:** opt the admin panel out of instant navigation validation ([1512ef6](https://github.com/cevi/conveniat-webpage/commit/1512ef6699728fe5c2d8f5927985a56d59d40220))
* **app:** preview banner pushes app content down instead of covering it ([e80a91d](https://github.com/cevi/conveniat-webpage/commit/e80a91da1a6466e5ec0960aba519c248ee8b8fbd))
* **app:** preview banner pushes app content down instead of covering it ([150bbfa](https://github.com/cevi/conveniat-webpage/commit/150bbfa268e1c52390df26ba3eda32a845a22769))
* **auth:** cookie-less requests no longer abort the render ([0b51969](https://github.com/cevi/conveniat-webpage/commit/0b5196969c48817e35760ad8a24e96a65bcbdcef))

## [1.38.0](https://github.com/cevi/conveniat-webpage/compare/v1.37.0...v1.38.0) (2026-10-21)


### Features

* **billing:** sync a single participant from the actions menu ([14cc834](https://github.com/cevi/conveniat-webpage/commit/14cc83499e7afec66b7e850f848df8aaeec3ce43))
* **billing:** sync a single participant from the actions menu ([823b52c](https://github.com/cevi/conveniat-webpage/commit/823b52ca18acb6b2fbcb5eeda8b0a49f2aa43890))
* **billing:** the billing team reads the mails sent for its registrations ([a564b29](https://github.com/cevi/conveniat-webpage/commit/a564b292d4c7402e2ed84d7e8c6054fbc6f8b916))
* **billing:** the billing team reads the mails sent for its registrations ([b56f7de](https://github.com/cevi/conveniat-webpage/commit/b56f7de96762b678f86dc9877205e0b89fea6957))


### Bug Fixes

* **access:** everyone in the admin panel can open their own account ([83c44b4](https://github.com/cevi/conveniat-webpage/commit/83c44b46d2ddbb037fed50eaa300093e6b4380a8))
* **access:** everyone in the admin panel can open their own account ([edc2cf2](https://github.com/cevi/conveniat-webpage/commit/edc2cf267bd25771cb3c82abd57cdc9af0d803db))

## [1.37.0](https://github.com/cevi/conveniat-webpage/compare/v1.36.0...v1.37.0) (2026-10-21)


### Features

* **billing:** Anmeldenummer in the bill mail subject ([cee9c89](https://github.com/cevi/conveniat-webpage/commit/cee9c89ef4b968b3114713f2c1cd2e66faba1d44))
* **billing:** Anmeldenummer on the participant and in the bill mail subject ([b680001](https://github.com/cevi/conveniat-webpage/commit/b680001b9e46a6ed98453eef8e446ca486be67ec))
* **billing:** link double payments to the bill and report them ([4e7cd46](https://github.com/cevi/conveniat-webpage/commit/4e7cd46b103cfec2378465fad29ab92afa8b3def))
* **billing:** link double payments to the bill and report them ([0193e85](https://github.com/cevi/conveniat-webpage/commit/0193e851269147feac86bb2089b06baa8a0633a0))
* **billing:** search the billing list by QR reference ([0a5c0f0](https://github.com/cevi/conveniat-webpage/commit/0a5c0f0926ed8ecebb50f1682379463972d8854e))
* **billing:** search the billing list by QR reference ([87259e4](https://github.com/cevi/conveniat-webpage/commit/87259e442ac54797cf5deddd743927c21f0d12ed))
* **billing:** store the Anmeldenummer on the participant ([e527b4d](https://github.com/cevi/conveniat-webpage/commit/e527b4d08f5a064d1ffc81ed9d5d4005b8f7d351))


### Bug Fixes

* **billing:** print the MWST-Nr. on issued QR bills ([17eb1e0](https://github.com/cevi/conveniat-webpage/commit/17eb1e0fc2b82eaf16f2353a319588a25218cee9))
* **billing:** print the MWST-Nr. on issued QR bills ([347eb09](https://github.com/cevi/conveniat-webpage/commit/347eb091b1ce1d410586b42244bdbb348e5eaa77)), closes [#1142](https://github.com/cevi/conveniat-webpage/issues/1142)
* **billing:** review fixes for double payments ([4266b2e](https://github.com/cevi/conveniat-webpage/commit/4266b2ea7409c2f5510487c762c2c20b622fb753))


### Performance

* **billing:** write the booked bills four at a time ([e10a4e1](https://github.com/cevi/conveniat-webpage/commit/e10a4e13430d04a45824630acf17b6c4167dcf6c))

## [1.36.0](https://github.com/cevi/conveniat-webpage/compare/v1.35.0...v1.36.0) (2026-10-20)


### Features

* **billing:** bills whose mail fails are reviewed and reverted in the Cevi.DB ([d18ba7b](https://github.com/cevi/conveniat-webpage/commit/d18ba7b91a79b3efc3ec225be291fff7770c5b5f))
* **billing:** bills whose mail fails or bounces need manual review ([4f90c03](https://github.com/cevi/conveniat-webpage/commit/4f90c037c85866dc65faa2088af4bd1463c407fb))
* **billing:** optional daily bill generation and sending ([3db00a8](https://github.com/cevi/conveniat-webpage/commit/3db00a8c81eff0f9053fccec2302aa25c33c2c9f))
* **billing:** optional daily bill generation and sending ([177933e](https://github.com/cevi/conveniat-webpage/commit/177933e3ce50d484e0935adbb3bb49c1bf47c018))
* **billing:** revert the Cevi.DB Anmeldestatus when a bill mail fails ([da7b054](https://github.com/cevi/conveniat-webpage/commit/da7b05494ab98fd0b5849fad06b72fa169ead088))
* **billing:** weekly report shows paid registrations ([b9d72f5](https://github.com/cevi/conveniat-webpage/commit/b9d72f5c53233f5ff2c7e2f1f3ee6042faf139ec))
* **billing:** weekly report shows paid registrations ([9454c93](https://github.com/cevi/conveniat-webpage/commit/9454c93a0bd60d19909d2ecdce7cd16863678852))


### Bug Fixes

* **billing:** a sync with errors no longer locks bill generation ([1833b98](https://github.com/cevi/conveniat-webpage/commit/1833b9888302b63c8cbf78325102fc3af36873a0))
* **billing:** a sync with errors no longer locks bill generation ([f94d45b](https://github.com/cevi/conveniat-webpage/commit/f94d45b1b75b70e79ac9f57f6d0f1b5a8fac5691))
* **billing:** book a bill paid with up to CHF 5 too much ([10e3346](https://github.com/cevi/conveniat-webpage/commit/10e33462774664e85f7310900dde80c8122863fd))
* **billing:** book a bill paid with up to CHF 5 too much ([aeafc79](https://github.com/cevi/conveniat-webpage/commit/aeafc7903899fa0ad90b07b97feab52f142d7db5))
* **billing:** close the gaps a second review found in failed bill mails ([37a571b](https://github.com/cevi/conveniat-webpage/commit/37a571bee6c3b7b6aed01fca87fa9361bd839534))
* **billing:** refuse an Anmeldestatus the Cevi.DB question does not offer ([381e429](https://github.com/cevi/conveniat-webpage/commit/381e42970f45b5f30e07878d9925ad55d9a59f58))
* **billing:** refuse an Anmeldestatus the Cevi.DB question does not offer ([29eff5c](https://github.com/cevi/conveniat-webpage/commit/29eff5caa55d2bc787d34d3fe918a68954964ad8))
* cn() resolves Tailwind v4 class conflicts ([9ab38c6](https://github.com/cevi/conveniat-webpage/commit/9ab38c6944a394f7ec7edfcbcf3b4370fd8948a6))
* cn() resolves Tailwind v4 class conflicts ([4e79099](https://github.com/cevi/conveniat-webpage/commit/4e79099c45b73b53877297ce1f6cc8fc2092b270)), closes [#2196](https://github.com/cevi/conveniat-webpage/issues/2196)
* **email:** a delay notice no longer marks a mail as failed ([e83cf44](https://github.com/cevi/conveniat-webpage/commit/e83cf44d8afc56f18c91ce06599123a6c8801c05))
* **email:** a delay notice no longer marks a mail as failed ([e546eca](https://github.com/cevi/conveniat-webpage/commit/e546eca72d945b1f8811720136b9dceb47f7b049))
* **email:** read a delay notice without recipient blocks by its wording ([ab6b902](https://github.com/cevi/conveniat-webpage/commit/ab6b9024db08f778d1b3dbeb4d7d1eced4451fe5))
* **menu:** nav section headers keep Montserrat under tailwind-merge 3 ([4c0a004](https://github.com/cevi/conveniat-webpage/commit/4c0a004838d8c88897296730fb9adeddb49bf24c))

## [1.35.0](https://github.com/cevi/conveniat-webpage/compare/v1.34.0...v1.35.0) (2026-10-20)


### Features

* **forms:** availability calendar marks Aufbau, Hauptlager and Abbau ([e71bbe2](https://github.com/cevi/conveniat-webpage/commit/e71bbe20f9d390be9648457b8f260c885837b30d))
* **forms:** availability calendar marks Aufbau, Hauptlager and Abbau ([2becebe](https://github.com/cevi/conveniat-webpage/commit/2becebe7eb8111fbf98595578439c1378e21bf46))


### Bug Fixes

* **forms:** calmer phase colours on the availability calendar ([c142355](https://github.com/cevi/conveniat-webpage/commit/c142355139f17d94ebe2877ec4d8d2c5de2d8198))
* **forms:** confirmation mail lists marked days as readable dates ([1449b9c](https://github.com/cevi/conveniat-webpage/commit/1449b9cbb6dc8684be9910af1557b66da7acf4da))
* **forms:** confirmation mail lists marked days as readable dates ([25f266d](https://github.com/cevi/conveniat-webpage/commit/25f266d2e94bf3c2554365e117e1d79b5703ef19))
* **forms:** confirmation mail shows the labels of chosen answers ([28778e5](https://github.com/cevi/conveniat-webpage/commit/28778e547cd06007f9a16b824617f1b444727b9a))
* **forms:** confirmation mail shows the labels of chosen answers ([52d770c](https://github.com/cevi/conveniat-webpage/commit/52d770c575c4e5017de9e171b79c67a02c40daf9))
* **forms:** confirmation mail skips lines about unanswered questions ([d7a6764](https://github.com/cevi/conveniat-webpage/commit/d7a6764139bec17da0439cf611fd84138304a41d))
* **forms:** confirmation mail skips lines about unanswered questions ([9263752](https://github.com/cevi/conveniat-webpage/commit/926375297fd9fd2d22fbae6f5bd70c99b79bea98))
* **schedule:** leader notes no longer reach participants through the programme ([12f5bee](https://github.com/cevi/conveniat-webpage/commit/12f5bee83173fdc232ff689ccf7059bed3301d17))


### Performance

* **chat:** count chat members only up to the large-chat threshold when marking read ([239dd6b](https://github.com/cevi/conveniat-webpage/commit/239dd6bb348a20087024f7e7ff5ccaafd9e72608))
* **chat:** count chat members only up to the large-chat threshold when marking read ([778702f](https://github.com/cevi/conveniat-webpage/commit/778702f4c7c5c70138a604dade3a65fa7cedeb54)), closes [#2166](https://github.com/cevi/conveniat-webpage/issues/2166)

## [1.34.0](https://github.com/cevi/conveniat-webpage/compare/v1.33.0...v1.34.0) (2026-10-19)


### Features

* **billing:** every booked payment names the bank transaction that paid it ([e3f2d50](https://github.com/cevi/conveniat-webpage/commit/e3f2d50147a27f9a5e44c43de5a17f40ee02bd1d))
* **billing:** import bank payments and mark matched bills paid ([573cfc8](https://github.com/cevi/conveniat-webpage/commit/573cfc88de70ececa4cb47164756d3268310d891))
* **billing:** import bank payments and mark matched bills paid ([957c900](https://github.com/cevi/conveniat-webpage/commit/957c900cd9befe5414736a53bb88993d76ee22ec))


### Bug Fixes

* **billing:** a paid bill is never mailed again, re-booked or lost by the sync ([0c3f744](https://github.com/cevi/conveniat-webpage/commit/0c3f744113ef46782f3cddbb7ecc01d1bea0c2e9))
* **forms:** attach files to a form without signing in ([6db4dee](https://github.com/cevi/conveniat-webpage/commit/6db4deec0183af1006598ba19632773c93cd1084))
* **forms:** attach files to a form without signing in ([449a997](https://github.com/cevi/conveniat-webpage/commit/449a997084edb062d70dfae7b69dc273b5257b74))

## [1.33.0](https://github.com/cevi/conveniat-webpage/compare/v1.32.0...v1.33.0) (2026-10-14)


### Features

* **forms:** name helper areas instead of Ressorts and offer a general helper ([1356e29](https://github.com/cevi/conveniat-webpage/commit/1356e29136bab196e141a6601a3b7827edbfea19))
* **forms:** name helper areas instead of Ressorts and offer a general helper ([4419b01](https://github.com/cevi/conveniat-webpage/commit/4419b01c7abafcb68f6c6d447887782951aa3ca3))


### Bug Fixes

* **deps:** update Next.js to 16.4.1 and React to 19.2.9 ([a22b561](https://github.com/cevi/conveniat-webpage/commit/a22b56136666df9b8708867434213354746a3074))
* **deps:** update Next.js to 16.4.1 and React to 19.2.9 ([225a79a](https://github.com/cevi/conveniat-webpage/commit/225a79a19e8dca8551783f1f90d16e814e821099))
* **i18n:** set the lang attribute on the global error page ([5cc1260](https://github.com/cevi/conveniat-webpage/commit/5cc1260250bc8dd25d622b5108210c302216b39b))
* **i18n:** translate hardcoded strings in the public UI ([e299891](https://github.com/cevi/conveniat-webpage/commit/e2998913833e6edb7482f68519984d05707605a0))
* **i18n:** translate hardcoded strings in the public UI ([801be25](https://github.com/cevi/conveniat-webpage/commit/801be25b1277be67940a1c4bf8943a941f351068)), closes [#2206](https://github.com/cevi/conveniat-webpage/issues/2206)
* **map:** keep the old worker name for tabs opened before the deploy ([9a82c61](https://github.com/cevi/conveniat-webpage/commit/9a82c619950cd4b48557fdac085d7d57a9e3b4ae))
* **map:** load the MapLibre worker from a versioned URL ([e55d420](https://github.com/cevi/conveniat-webpage/commit/e55d420cce8bfa7fd33843ad8cf54bdf99fbfc6a))
* **map:** load the MapLibre worker from a versioned URL ([75470c6](https://github.com/cevi/conveniat-webpage/commit/75470c617506452c2f75ad9d40266de6e2d8ff50)), closes [#2257](https://github.com/cevi/conveniat-webpage/issues/2257)

## [1.32.0](https://github.com/cevi/conveniat-webpage/compare/v1.31.1...v1.32.0) (2026-10-12)


### Features

* **admin:** full admins can merge two users of one person ([83e3b8e](https://github.com/cevi/conveniat-webpage/commit/83e3b8ebd9f30357b3d65d8ce1a3bb3523c9b0d0))
* **admin:** full admins can merge two users of one person ([7950213](https://github.com/cevi/conveniat-webpage/commit/7950213a95e161b783c2126e0f5b313adc6ce85c))
* **schedule:** programme per Quartier as a compact agenda, with leader notes on the detail page ([7ba64ae](https://github.com/cevi/conveniat-webpage/commit/7ba64ae817ed69d77ce4a29d33bc52f089e848dc))
* **schedule:** programme per Quartier as a compact agenda, with leader notes on the detail page ([36718e7](https://github.com/cevi/conveniat-webpage/commit/36718e7439d961f19e8b38825ddf39db1bfb74cd))
* **settings:** reload groups and permissions from Cevi.DB on request ([624aa30](https://github.com/cevi/conveniat-webpage/commit/624aa304fdd5d0d09e126dbf2a931fcd4f3547b0))
* **settings:** reload groups and permissions from Cevi.DB on request ([92df627](https://github.com/cevi/conveniat-webpage/commit/92df627a8665095e946fd3f2d52e354cd6ca75b0))


### Bug Fixes

* **admin:** participant exports and enrolment writes are admin and web only ([4c09c9f](https://github.com/cevi/conveniat-webpage/commit/4c09c9f329bda3ecb340c3c1dceeb9c2869367a6))
* **admin:** participant exports and enrolment writes are admin and web only ([a8ab690](https://github.com/cevi/conveniat-webpage/commit/a8ab690fac283f08c0b896f8ea9c23c8cd78674b))
* **analytics:** consent follows other tabs and PostHog recovers from a failed start ([311ab78](https://github.com/cevi/conveniat-webpage/commit/311ab780288558ae6d977ed58df21a78074cafa2))
* **analytics:** count page views and errors cookieless without consent ([5a9e7b9](https://github.com/cevi/conveniat-webpage/commit/5a9e7b9141ad45ff6d1c5c186289d9c7aa46da49))
* **analytics:** PostHog counts anonymously until consent ([cdad615](https://github.com/cevi/conveniat-webpage/commit/cdad615006b4d0c6a4733d8ba4aba071a53d16f9))
* **analytics:** PostHog only starts after consent ([23f42f2](https://github.com/cevi/conveniat-webpage/commit/23f42f227f81d2ae4db18a43d2b06c0bdc2abaaf))
* **analytics:** shorter consent question ([4d72671](https://github.com/cevi/conveniat-webpage/commit/4d72671a60febebdfedab8eb3009f9fc62d6a2b2))
* **auth:** a kept token never holds back a cookie that clears the session ([30c7223](https://github.com/cevi/conveniat-webpage/commit/30c7223f933410b635f61bb6ad3507db71e92150))
* **auth:** a login only claims a user by email that has no Cevi.DB id yet ([c0f0b9a](https://github.com/cevi/conveniat-webpage/commit/c0f0b9abec837f5288b211a53cf44f29296d0749))
* **auth:** a login only claims a user by email that has no Cevi.DB id yet ([4e63dcd](https://github.com/cevi/conveniat-webpage/commit/4e63dcd48d5fbd6b4b0250231e31dc63be88ba7c))
* **auth:** a refused refresh no longer ends the session of another device ([39ab781](https://github.com/cevi/conveniat-webpage/commit/39ab78164d643bcaba7bce691575037f1f0e48e7))
* **auth:** a response only sets the session cookie when the session changed ([b2fbfd2](https://github.com/cevi/conveniat-webpage/commit/b2fbfd2aca3dd5b1ae02679cfbb595b46f8caaf1))
* **auth:** a response only sets the session cookie when the session changed ([443ba2c](https://github.com/cevi/conveniat-webpage/commit/443ba2c392c8197bb2a9a6dc9e04a282aae9f648))
* **auth:** a session ends when Cevi.DB refuses its refresh token ([bebaeda](https://github.com/cevi/conveniat-webpage/commit/bebaeda995509ddd255e6fcef6672663771b39f5))
* **auth:** a session ends when Cevi.DB refuses its refresh token ([b3e7213](https://github.com/cevi/conveniat-webpage/commit/b3e72133fd7b7e24e861430e3fd938e325a04dbd))
* **auth:** a sync only counts once the Payload user is stored ([0377e89](https://github.com/cevi/conveniat-webpage/commit/0377e898f515ab23338361ad42d47a12c37567d5))
* **billing:** Banana export always books against 11000 and [CA] ([acc8a23](https://github.com/cevi/conveniat-webpage/commit/acc8a23517be1d64c54a251abf37a71d9b834fa7))
* **billing:** Banana export always books against 11000 and [CA] ([20c6248](https://github.com/cevi/conveniat-webpage/commit/20c624884179c554ad914967b07a696c90467258))
* **chat:** only full admins read chats between participants ([27b520c](https://github.com/cevi/conveniat-webpage/commit/27b520c5c89ca286a2cb50dbbb82fd1c702f5208))
* **chat:** only full admins read chats between participants ([e03dfa1](https://github.com/cevi/conveniat-webpage/commit/e03dfa14cc8651bcc296830334731ab8a59611e0))
* **chat:** sending a message checks its permissions on the transaction's connection ([8b832ea](https://github.com/cevi/conveniat-webpage/commit/8b832ea2eb6aa5cfc2ac4d6c6f18ae3a1efe41e0))
* **chat:** sending a message checks its permissions on the transaction's connection ([5c09e5c](https://github.com/cevi/conveniat-webpage/commit/5c09e5c8742fd59a38ec23d4236112848f7a2d83)), closes [#2164](https://github.com/cevi/conveniat-webpage/issues/2164)
* **chat:** support desk refetches when a realtime event could not be checked ([891679d](https://github.com/cevi/conveniat-webpage/commit/891679dad1f7cec0f3b76e6c42bce80668ba791a))
* **init:** a failed seeding check no longer starts a fresh install ([5b39f31](https://github.com/cevi/conveniat-webpage/commit/5b39f31297b5a41edab9388d0509e28da575ab3a))
* **init:** a failed seeding check no longer starts a fresh install ([98006df](https://github.com/cevi/conveniat-webpage/commit/98006dfc695216c3de9dedacc7f2252bed1b1747))
* **logging:** errors logged under `error` keep their message and stack ([bddbbba](https://github.com/cevi/conveniat-webpage/commit/bddbbba4ae3fb8c0744a6d3af6db6d613484d28b))
* **logging:** errors logged under `error` keep their message and stack ([98ffe98](https://github.com/cevi/conveniat-webpage/commit/98ffe9865538c387e9add30bdc292f9a34859ec8)), closes [#2216](https://github.com/cevi/conveniat-webpage/issues/2216)
* **offline:** stale-bundle recovery keeps the push subscription ([cb1b6e0](https://github.com/cevi/conveniat-webpage/commit/cb1b6e0e4d58d01a04e480bd8acbb0aa7568a1ca))
* **offline:** stale-bundle recovery keeps the push subscription ([2e0f707](https://github.com/cevi/conveniat-webpage/commit/2e0f7077bbc453b5969a72ea19c4ce9d21919031)), closes [#2185](https://github.com/cevi/conveniat-webpage/issues/2185)
* **onboarding:** cookie answers stack at the same width ([f747186](https://github.com/cevi/conveniat-webpage/commit/f74718684ec9f26635017639f35b9801e766f6b5))
* **onboarding:** cookie answers stack at the same width ([f3db3da](https://github.com/cevi/conveniat-webpage/commit/f3db3da38ecb3b75dc19b4e9aa08fe335bc75263))
* **onboarding:** loading spacer uses the cookie step's labels and widths ([80d2c5f](https://github.com/cevi/conveniat-webpage/commit/80d2c5f605ab9a0d20682e9630bae6e2212d524d))
* payload.find queries no longer stop at ten documents ([d55bd55](https://github.com/cevi/conveniat-webpage/commit/d55bd553301d3cf84bead014e7ecb30ec1ee03ff))
* payload.find queries no longer stop at ten documents ([5122cee](https://github.com/cevi/conveniat-webpage/commit/5122cee28018db45e527812d97cbdeed410dfae5)), closes [#2143](https://github.com/cevi/conveniat-webpage/issues/2143)
* **schedule:** review findings on the programme redesign ([b0e439d](https://github.com/cevi/conveniat-webpage/commit/b0e439daad5deeab4dd1a7f1026097bc5a2d2099))
* **search:** index only public pages and close public read on the index ([f377fd8](https://github.com/cevi/conveniat-webpage/commit/f377fd89c78f26f248a63c27b063c9971f685a76))
* **upload:** a rate-limited image can be tried again, an oversized incident photo says so ([79d3a0d](https://github.com/cevi/conveniat-webpage/commit/79d3a0df4d28b0b8eda553febd28f9dbb264b813))
* **upload:** one module signs every presigned URL, against an upload policy ([8ee2a0f](https://github.com/cevi/conveniat-webpage/commit/8ee2a0fa8aa6bd5facf36e3c20c94930d6a80097))
* **upload:** only the image that uploaded leaves the list, not its namesake ([9abfaa0](https://github.com/cevi/conveniat-webpage/commit/9abfaa04bb34be52e691b153bc53dae5490be07e))
* **upload:** presigned image uploads are bound to a signed type and size ([2afdbcf](https://github.com/cevi/conveniat-webpage/commit/2afdbcf57ec50e984e49159b6da544b755e0f91c))
* **upload:** presigned image uploads are bound to a signed type and size ([e4bc234](https://github.com/cevi/conveniat-webpage/commit/e4bc2344d39e0bcfd6adf20c9aa517cc245815b3))


### Dependencies

* **deps:** remove dependencies nothing imports ([2c241b0](https://github.com/cevi/conveniat-webpage/commit/2c241b00548c1db4f02de3a276f115225c77fb33))
* **deps:** remove dependencies nothing imports ([1fb3880](https://github.com/cevi/conveniat-webpage/commit/1fb3880cf8ce528e45d3088bf74f05a9eb1618e7)), closes [#2227](https://github.com/cevi/conveniat-webpage/issues/2227)

## [1.31.1](https://github.com/cevi/conveniat-webpage/compare/v1.31.0...v1.31.1) (2026-10-12)


### Bug Fixes

* **admin:** sidebar renders for a user who never collapsed a nav group ([cca1435](https://github.com/cevi/conveniat-webpage/commit/cca1435192c89b605ed933c181fa0d54443715aa))
* **admin:** sidebar renders for a user who never collapsed a nav group ([11186db](https://github.com/cevi/conveniat-webpage/commit/11186dbcb0befd09bf6396baea3b317470ad7061)), closes [#2126](https://github.com/cevi/conveniat-webpage/issues/2126) [#2127](https://github.com/cevi/conveniat-webpage/issues/2127)

## [1.31.0](https://github.com/cevi/conveniat-webpage/compare/v1.30.0...v1.31.0) (2026-10-12)


### Features

* **email:** mail status says sent, and keeps the server trail behind each recipient ([b951238](https://github.com/cevi/conveniat-webpage/commit/b9512381b25cab03d03f770605645e359bd3bff0))
* **email:** mail status says sent, with the server trail behind each recipient ([711a94b](https://github.com/cevi/conveniat-webpage/commit/711a94bbea3f4c5aeb5aedc21ccfec535a67bed8))


### Bug Fixes

* **chat:** contact restriction applies when creating a chat and adding participants ([7c737ab](https://github.com/cevi/conveniat-webpage/commit/7c737ab89ef780bc350b1821097d47ef75846303))
* **chat:** contact restriction applies when creating a chat and adding participants ([7e72094](https://github.com/cevi/conveniat-webpage/commit/7e72094d1ca7e0be0348e6060dd3e8fda235f2c3))
* **email:** a bounce that names no recipient shows the server's answer ([cfaa61f](https://github.com/cevi/conveniat-webpage/commit/cfaa61ff9803e537dc63156604766b22b7aaa4f4))
* **email:** a delivery report counts only when it quotes the Message-ID of the mail ([82c815c](https://github.com/cevi/conveniat-webpage/commit/82c815c191c8eda22bf31fb1fc0f72ec008d95a6))
* **email:** a delivery report counts only when it quotes the Message-ID of the mail ([7054ceb](https://github.com/cevi/conveniat-webpage/commit/7054ceb092637c7629483e015df5a1c8e5004e4d))
* **email:** a display name with escaped quotes is still no recipient ([405015c](https://github.com/cevi/conveniat-webpage/commit/405015ccfad38922395d979c65fe9d76d0f0cce3))
* **email:** a quoted display name is no recipient, a later hop's id ties a bounce to its send ([cfd4fea](https://github.com/cevi/conveniat-webpage/commit/cfd4fea5f8318b6d606ffbd763a78d313be48b36))
* **email:** a quoted display name is no recipient, a later hop's own id ties a bounce to its send ([6969f7f](https://github.com/cevi/conveniat-webpage/commit/6969f7fac8c6682585408322446b11d94f54588b))
* **onboarding:** a pending push target is reached only with its query and fragment ([f799115](https://github.com/cevi/conveniat-webpage/commit/f7991156662d4260f3a55236150a4b288f621a95))
* **onboarding:** entrypoint only follows a redirect target on its own origin ([3cab72a](https://github.com/cevi/conveniat-webpage/commit/3cab72a7b26444ed53268709e77f2fedce8ed29b))
* **onboarding:** entrypoint only follows a redirect target on its own origin ([cfbe3eb](https://github.com/cevi/conveniat-webpage/commit/cfbe3eb9c41a6a4569710a99dbff66801eb18e41))
* **onboarding:** reject a same-origin link whose path names another origin ([9434ac6](https://github.com/cevi/conveniat-webpage/commit/9434ac6e77ed4034bd215a61c517b488e9c26829))
* **push:** only send web pushes to known push services ([8d50902](https://github.com/cevi/conveniat-webpage/commit/8d509027020e928287b2cba0599fa1963b6ebcb1))
* **push:** only send web pushes to known push services ([387e726](https://github.com/cevi/conveniat-webpage/commit/387e7266befa8b1cbf0df3715becb2e18d75f876))
* **schedule:** shift withdrawal deadline holds on the workshop mutations ([6e997d4](https://github.com/cevi/conveniat-webpage/commit/6e997d4b94be01334cc7920eec971fcc6cae635c))
* **schedule:** shift withdrawal deadline holds on the workshop mutations ([730e0e9](https://github.com/cevi/conveniat-webpage/commit/730e0e95dc1ae4a4877a39ca42cb55cf7149dc6f))
* **seo:** llms.txt lists only published pages open to everyone ([43f605b](https://github.com/cevi/conveniat-webpage/commit/43f605be3e7074f78c477a04a0e28d59ea17d75f))
* **seo:** llms.txt lists only published pages open to everyone ([ef2d3a0](https://github.com/cevi/conveniat-webpage/commit/ef2d3a0cc4b17dfdb082689be4cebc3718a5ebb2))


### Performance

* **next:** turn optimistic routing back on ([69aefd9](https://github.com/cevi/conveniat-webpage/commit/69aefd940a63fe6167b224fd0b14f84e8c4279cb))
* **next:** turn optimistic routing back on ([d6880cd](https://github.com/cevi/conveniat-webpage/commit/d6880cd4e1603cbc74033bfba5773315c37a50d2))


### Dependencies

* **deps:** update Next.js to 16.4.0 ([99fd517](https://github.com/cevi/conveniat-webpage/commit/99fd517b4f00406164276eb1df3d600f834ccd00))
* **deps:** update Next.js to 16.4.0 ([355857a](https://github.com/cevi/conveniat-webpage/commit/355857af748db04f814faf47e05e4fe7d2f82c5e))

## [1.30.0](https://github.com/cevi/conveniat-webpage/compare/v1.29.0...v1.30.0) (2026-10-10)


### Features

* **cevidb:** keep the stored browser session alive ([e117ba0](https://github.com/cevi/conveniat-webpage/commit/e117ba0ce71a74719ed172c9d6253d42c2b46ca4))
* **cevidb:** keep the stored browser session alive ([9a3411a](https://github.com/cevi/conveniat-webpage/commit/9a3411a4082167952ece3e60608ec044b951e7ae))
* **email:** addresses that bounced for good get no more mail ([f3edb98](https://github.com/cevi/conveniat-webpage/commit/f3edb98d76c11e74896573c0ff0804df0e430cce))
* **email:** addresses that bounced for good get no more mail ([9828756](https://github.com/cevi/conveniat-webpage/commit/98287560d0f08f1ed9e9509c8004e26bc9ae1286))
* **email:** addresses that keep bouncing for two weeks get no more mail ([4e98cc3](https://github.com/cevi/conveniat-webpage/commit/4e98cc33e1afc61f4c047bb104c2b2479bc2cc33))
* **email:** addresses that keep bouncing for two weeks get no more mail ([3387d33](https://github.com/cevi/conveniat-webpage/commit/3387d332abefaa7292ea85558f386c475a484c4b))
* **email:** mail status shows one row per recipient ([777124a](https://github.com/cevi/conveniat-webpage/commit/777124a73c3632adba3bc2d479feb6e7e4547ae8))
* **email:** mail status shows one row per recipient ([9e7ae59](https://github.com/cevi/conveniat-webpage/commit/9e7ae5998f12542bb8e38ae7fcc195ee141432a5))


### Bug Fixes

* **billing:** a locked step says why it is locked ([88cc9ff](https://github.com/cevi/conveniat-webpage/commit/88cc9ffc5a6fcf596676f1b24abfb857845b8c0f))
* **billing:** a locked step says why it is locked ([4f686ec](https://github.com/cevi/conveniat-webpage/commit/4f686ec0889c44e13628197a855479cb390f9b8f))
* **cevidb:** every request to Cevi.DB identifies as conveniat27-ERP ([02253d0](https://github.com/cevi/conveniat-webpage/commit/02253d044ae74c690cea5691c386d91ef5b8754d))
* **cevidb:** every request to Cevi.DB identifies as conveniat27-ERP ([e0c0899](https://github.com/cevi/conveniat-webpage/commit/e0c0899aad0048d762b64c63ec336934ec98b3b6))
* **cevidb:** keep-alive does not take an error page for a working session ([19fe60f](https://github.com/cevi/conveniat-webpage/commit/19fe60f8bbc7adda191bd1e8b36a7807b8d92f1c))
* **email:** a bounce is recorded for the address that failed ([85b7221](https://github.com/cevi/conveniat-webpage/commit/85b72219695d6a868a95d4b5b105e229eda3ed01))
* **email:** a recipient named twice in a report keeps the server's answer ([8460d37](https://github.com/cevi/conveniat-webpage/commit/8460d370ff660111c9a9cfa44a3f30d1ce10c966))
* **email:** a report naming nobody follows the queue id it quotes ([f25d953](https://github.com/cevi/conveniat-webpage/commit/f25d953423589ad8826014ea7a3e538feba1da00))
* **email:** a resend counts as its own attempt, a dead mailbox stays suppressed ([b154a81](https://github.com/cevi/conveniat-webpage/commit/b154a81a45eb6f9e2501e0a8dab92ac2a77da151))
* **email:** delivery reports name the real recipient and are stored once ([98ce733](https://github.com/cevi/conveniat-webpage/commit/98ce733dc4e2ec0644681896a9e71190b12007f9))
* **email:** delivery reports name the real recipient and are stored once ([f0c6713](https://github.com/cevi/conveniat-webpage/commit/f0c67135b03819ec614a9a6c32d0257522a296c7))
* **email:** repeated bounces are counted by when the mail was sent ([82d4de9](https://github.com/cevi/conveniat-webpage/commit/82d4de97a60ae080613d85f5bb271bf73db0f0a9))
* **email:** resends and overrides apply to their own mail in a shared log ([f9f4e06](https://github.com/cevi/conveniat-webpage/commit/f9f4e06a82883573309594360a5e3d35b5b30e82))
* **email:** suppression counts each report for its own send and checks copies ([b5b00cd](https://github.com/cevi/conveniat-webpage/commit/b5b00cd2e5a8f3c513c010ff0afb10e65346d803))
* **email:** suppression counts each report for its own send and checks copies ([582e23d](https://github.com/cevi/conveniat-webpage/commit/582e23d3c53904d9e08d9807ebc785f6a249978c))
* **email:** suppression survives a database failure and odd addresses ([a10ca03](https://github.com/cevi/conveniat-webpage/commit/a10ca03ad1c32185fa1836895ffe73ba21d80d10))


### Dependencies

* **deps:** bump the npm_and_yarn group across 1 directory with 2 updates ([1520c25](https://github.com/cevi/conveniat-webpage/commit/1520c256e3b6c9740d8588a9fad6e4b474ecd4f3))
* **deps:** bump the npm_and_yarn group across 1 directory with 2 updates ([e268fc5](https://github.com/cevi/conveniat-webpage/commit/e268fc520730df5c4810e806d83749f125b85e50))

## [1.29.0](https://github.com/cevi/conveniat-webpage/compare/v1.28.0...v1.29.0) (2026-10-10)


### Features

* **email:** background mails wait in an outgoing queue ([484cdad](https://github.com/cevi/conveniat-webpage/commit/484cdad7bed91ce914d34c7c238bc379defa4ffb))
* **email:** background mails wait in an outgoing queue ([c2354dd](https://github.com/cevi/conveniat-webpage/commit/c2354dd9d0eb2394ae3ac8b1a75d1c030ba2f31b))


### Bug Fixes

* **admin:** emergency alert count on the dashboard updates after closing an alert ([6b38f79](https://github.com/cevi/conveniat-webpage/commit/6b38f79c62ccdc4ddd88eafc9fc9869599df262e))
* **admin:** emergency alert count on the dashboard updates after closing an alert ([db0b75d](https://github.com/cevi/conveniat-webpage/commit/db0b75de43f2889260724cc739bf1a467a95dc66))
* **auth:** Cevi.DB sign-in no longer throws when next-auth returns nothing ([3ded683](https://github.com/cevi/conveniat-webpage/commit/3ded683701c1bc3681b94d9b7aa3f72a270e1cfd))
* **auth:** Cevi.DB sign-in no longer throws when next-auth returns nothing ([03e17dd](https://github.com/cevi/conveniat-webpage/commit/03e17ddc42f6afd32c32ccbccde5f7635ee6d632))
* **billing:** Pflichtangaben reminder greets the AVPs by name ([99612b2](https://github.com/cevi/conveniat-webpage/commit/99612b2ef53735332778e53c89e6f1dbf811337d))
* **billing:** Pflichtangaben reminder greets the AVPs by name ([cb70dc2](https://github.com/cevi/conveniat-webpage/commit/cb70dc283610c537a6007b6319691282fbf64397))
* **email:** bounce stays visible when the relay report is read after it ([08b33d0](https://github.com/cevi/conveniat-webpage/commit/08b33d0abcb4920f6232655e470261994d56c687))
* **email:** bounce stays visible when the relay report is read after it ([d1ab772](https://github.com/cevi/conveniat-webpage/commit/d1ab7723d3a09847fec77257d472aa0dbf40fb8b))
* **email:** scope the bounce to the current attempt and to failed reports ([adf8328](https://github.com/cevi/conveniat-webpage/commit/adf83283810b4a329308736ce34193c9333dc48e))
* **posthog:** attach the release to server-side exceptions ([3fe844d](https://github.com/cevi/conveniat-webpage/commit/3fe844d9e0742cb645f5ddf230d538b3bbd44b1f))
* **posthog:** attach the release to server-side exceptions ([67b5c31](https://github.com/cevi/conveniat-webpage/commit/67b5c3183bc12dbf55bd02718f104cf3116f4a0e))
* **prerender:** app pages no longer fail on the first request after they expire ([3093603](https://github.com/cevi/conveniat-webpage/commit/30936030ce9ed4dd81d3e756cd108e2aa2801ede))
* **prerender:** app pages no longer fail on the first request after they expire ([1774587](https://github.com/cevi/conveniat-webpage/commit/177458758e1496cd9f06833e6a1b4e2f83f00a00))
* **preview:** a shared link leaves embedded documents on their published state ([eaa8908](https://github.com/cevi/conveniat-webpage/commit/eaa890867468c3520abfaff086b3c7ab2936a457))
* **preview:** a shared preview link opens only its own document ([db20ab1](https://github.com/cevi/conveniat-webpage/commit/db20ab113d0d8681135e0f13df2fbba4ed5556ad))


### Performance

* **cache:** flush only the published page instead of the whole cache ([080acaa](https://github.com/cevi/conveniat-webpage/commit/080acaa934bd90061a1015779432dd47ef4fa303))
* **cache:** flush only the published page instead of the whole cache ([8fc9f26](https://github.com/cevi/conveniat-webpage/commit/8fc9f26fb03869b49734b44a864ec9ddc4d54f21))
* **links:** file links are no longer prefetched ([0777230](https://github.com/cevi/conveniat-webpage/commit/077723076ad756af719ac5cdac2df751ef6387e4))
* **links:** file links are no longer prefetched ([c67e557](https://github.com/cevi/conveniat-webpage/commit/c67e5579f3ac03e41945b8c0d4bd15249e05567c))


### Dependencies

* **deps:** bump Payload CMS to 3.90.2 and refresh dependencies ([bed38ce](https://github.com/cevi/conveniat-webpage/commit/bed38cea631760fb1f59764c38fb2a3eb3fbc80b))
* **deps:** bump Payload CMS to 3.90.2 and refresh dependencies ([a0ecb7c](https://github.com/cevi/conveniat-webpage/commit/a0ecb7cf8384cbe32d50ffc5a02d881157457e4d))

## [1.28.0](https://github.com/cevi/conveniat-webpage/compare/v1.27.0...v1.28.0) (2026-10-01)


### Features

* **access:** one role model from Cevi.DB groups, and an overview that explains any person ([7626fd1](https://github.com/cevi/conveniat-webpage/commit/7626fd10eb25e99c9ffb3839a0d5384877e63fcd))
* **access:** one role model from Cevi.DB groups, and an overview that explains any person ([3b2709a](https://github.com/cevi/conveniat-webpage/commit/3b2709a7b3a20ccf6932d2abce694489729cfc06))
* **admin:** access overview lists a person's rights in words, with the group behind each ([9e13890](https://github.com/cevi/conveniat-webpage/commit/9e138902d88b249988cfc80412b5edb6d75675a4))
* **admin:** compare two versions of a page rendered side by side ([b165738](https://github.com/cevi/conveniat-webpage/commit/b1657388f330dee3df1416f03535f394be56c294))
* **admin:** compare two versions of a page rendered side by side ([35f4985](https://github.com/cevi/conveniat-webpage/commit/35f4985e09a211957026034763fe398812c7f3fa))
* **admin:** custom admin views sit inside their sidebar group ([b6dceba](https://github.com/cevi/conveniat-webpage/commit/b6dceba743015c6a1d9b850a25bedb4d40064f98))
* **admin:** custom admin views sit inside their sidebar group ([508fdc0](https://github.com/cevi/conveniat-webpage/commit/508fdc06cb8e793077793441eaae1262fb331deb))
* **admin:** version history shows what is live and folds drafts under their publication ([06ba457](https://github.com/cevi/conveniat-webpage/commit/06ba45705f5e5e9873f0309b393bade675f0ff64))
* **admin:** version history shows what is live and folds drafts under their publication ([339b55f](https://github.com/cevi/conveniat-webpage/commit/339b55fe316a239f70d628b1d8eedb6b0496891e))


### Bug Fixes

* **access:** no operation is left at Payload's "any logged-in user" default ([bd2f9d5](https://github.com/cevi/conveniat-webpage/commit/bd2f9d57d12c8bb98fe4f91b72f4acd7d93f1f3d))
* **admin:** a stored version needs its own token, and renders without a slug ([bb14414](https://github.com/cevi/conveniat-webpage/commit/bb1441432379494c47506cff2ab645538111f413))
* **admin:** access overview shows the internal collections and the versions rule ([dbb6e2c](https://github.com/cevi/conveniat-webpage/commit/dbb6e2c0925ac7e4a5dc95dc67797905e7544981))
* **admin:** dashboard cards share one height and one grid ([38e506f](https://github.com/cevi/conveniat-webpage/commit/38e506f4245dded9476bc62c181306a15f1d0531))
* **admin:** dashboard cards share one height and one grid ([da31eba](https://github.com/cevi/conveniat-webpage/commit/da31eba0f05c905a6b9652f5e3eeb6658189ccb8))
* **admin:** version history picks a version inside Payload's compare drawer ([9623569](https://github.com/cevi/conveniat-webpage/commit/96235695bcea288a11ebdd529db589cb446f75e7))
* **push:** only the owner can unsubscribe, and the send helper is no server action ([c31d1a0](https://github.com/cevi/conveniat-webpage/commit/c31d1a013c0435527491932cecefdc5329f173b2))
* **push:** only the owner can unsubscribe, and the send helper is no server action ([865879f](https://github.com/cevi/conveniat-webpage/commit/865879fcf24b350f8a64ab4b4c1a0912bcc7586f))


### Dependencies

* **deps:** bump next ([fe58162](https://github.com/cevi/conveniat-webpage/commit/fe58162c174f4ec53c0134fa0e45d5b81c12ebef))
* **deps:** bump next from 16.3.3 to 16.3.6 in the npm_and_yarn group across 1 directory ([6edfcf7](https://github.com/cevi/conveniat-webpage/commit/6edfcf7af4d3167b01372aa210a5afa0d5b53c5d))

## [1.27.0](https://github.com/cevi/conveniat-webpage/compare/v1.26.0...v1.27.0) (2026-09-30)


### Features

* **documents:** show where a document is used ([f451724](https://github.com/cevi/conveniat-webpage/commit/f4517249ac2b2da65a42005099726e863aa47cb0))
* **documents:** show where a document is used ([b991afc](https://github.com/cevi/conveniat-webpage/commit/b991afc8cee1de060c46eb4c5bc166fa0b0b702a))
* **material:** suggest registered people for "Wer holt ab?" ([db622ba](https://github.com/cevi/conveniat-webpage/commit/db622ba538da5a4048057c524693ca57817e239a))
* **material:** suggest registered people for "Wer holt ab?" ([27dc9d1](https://github.com/cevi/conveniat-webpage/commit/27dc9d187fd7f82953e032c29efff4a301b123e9))


### Bug Fixes

* **documents:** a document linked from a live page never shows as unused ([8108eba](https://github.com/cevi/conveniat-webpage/commit/8108eba0de700954b65f5c1d3ed5a148dd716223))
* **documents:** a document linked from a live page never shows as unused ([48abf29](https://github.com/cevi/conveniat-webpage/commit/48abf29ed81fb60a80f518096997fd25dc61b27e))
* **map:** a guest reporting a problem is asked to log in ([d093a89](https://github.com/cevi/conveniat-webpage/commit/d093a89ef7861fd89e0784ce51cdd723a43f33d9))
* **map:** guests can open the camp map ([f09fee2](https://github.com/cevi/conveniat-webpage/commit/f09fee2daa3dee9dd97b2b525efc084d8efcfc1c))
* **map:** guests can open the camp map ([3b108f6](https://github.com/cevi/conveniat-webpage/commit/3b108f686a4bfeed58f5f6b07e284fa25ba6920d))
* **material:** pickup suggestions survive a Payload error and match word starts ([6b6aade](https://github.com/cevi/conveniat-webpage/commit/6b6aadef9bae4574a12f5551362f9583c249a71f))
* **offline:** download every font the map labels with ([190f104](https://github.com/cevi/conveniat-webpage/commit/190f1041a2d1ca1b7ba9876a15e72816d2d625ff))
* **offline:** download every font the map labels with ([8689edc](https://github.com/cevi/conveniat-webpage/commit/8689edcdad32c9d600b63004912385842a38a036))
* **offline:** serve downloaded map tiles to the map worker ([c084514](https://github.com/cevi/conveniat-webpage/commit/c084514c3806cf80c6296621fb7ad8b10f459eea))
* **offline:** serve downloaded map tiles to the map worker ([6fbbdf7](https://github.com/cevi/conveniat-webpage/commit/6fbbdf7b48dce22f41344093749ab3538d6a8c18))
* **offline:** settings show the download as done only when it ran ([34f35d3](https://github.com/cevi/conveniat-webpage/commit/34f35d39948ae44e9fc771c57f647256928d8b46))
* **offline:** settings show the download as done only when it ran ([e6aabc2](https://github.com/cevi/conveniat-webpage/commit/e6aabc263bb9d4061c1772ddf488138291ac00bb))
* **offline:** the worker's own offline pages speak the user's language ([722b5b4](https://github.com/cevi/conveniat-webpage/commit/722b5b4f254821c86a4cc27aa7d2a81f50f8bbe7))
* **offline:** the worker's own offline pages speak the user's language ([2aa8f84](https://github.com/cevi/conveniat-webpage/commit/2aa8f84eebcbc78d26216484b9e7488b680deade))


### Performance

* **tracing:** also drop the scheduler's read of its stats global ([3b2cc47](https://github.com/cevi/conveniat-webpage/commit/3b2cc479f4b8fa10f09a0250dbff7420b6c738ec))
* **tracing:** drop the traces of the job runner's and heartbeat's polling ([d014ce4](https://github.com/cevi/conveniat-webpage/commit/d014ce4e64ff59be88f2ab0b7405ff1f47ea75f4))
* **tracing:** drop the traces of the job runner's and heartbeat's polling ([4c3ddcf](https://github.com/cevi/conveniat-webpage/commit/4c3ddcf9258d87f069a642818e019dee29ff1e31))

## [1.26.0](https://github.com/cevi/conveniat-webpage/compare/v1.25.0...v1.26.0) (2026-09-29)


### Features

* **material:** calmer depot screens with clearer figures ([67daefc](https://github.com/cevi/conveniat-webpage/commit/67daefcb1f238fe1618424b8d9df491d635aca06))
* **material:** calmer depot screens with clearer figures ([e733bf2](https://github.com/cevi/conveniat-webpage/commit/e733bf21e94a568259cdc25072a2aea33c18106d))
* **push:** deliver pushes through a queue with retries ([f105826](https://github.com/cevi/conveniat-webpage/commit/f1058260d123fb88445c2616c91dc8cb52fda44c))
* **push:** deliver pushes through a queue with retries ([e580b97](https://github.com/cevi/conveniat-webpage/commit/e580b9737bc8f76b8c4e9adae73eb476be37ee81))
* **push:** one notification per chat, a separate one per announcement ([6b21feb](https://github.com/cevi/conveniat-webpage/commit/6b21febff7e5cc791ac133040d5c308cef879334))
* **push:** one notification per chat, a separate one per announcement and emergency ([c680b2d](https://github.com/cevi/conveniat-webpage/commit/c680b2d8988264556a81e5977a04a33feb87820f))


### Bug Fixes

* **forms:** clear the service worker's pages when switching the login ([e2dec6e](https://github.com/cevi/conveniat-webpage/commit/e2dec6e0f4d1b9521e81270eab08e36068b437db))
* **forms:** drop the previous user's cached data when switching the login ([ad86ee4](https://github.com/cevi/conveniat-webpage/commit/ad86ee4a74ddadb0826284c880c4d1fe1d268c3a))
* **forms:** drop the previous user's cached data when switching the login ([f14a0d0](https://github.com/cevi/conveniat-webpage/commit/f14a0d0acacccd57d21cc17d56d6ca599545de26))
* **forms:** flush after the sign-out and clear the in-memory cache too ([5942199](https://github.com/cevi/conveniat-webpage/commit/5942199c37066bb8411b12c6e748425dbad31029))
* **forms:** let the persister write the empty cache before flushing ([56a5edc](https://github.com/cevi/conveniat-webpage/commit/56a5edc6552862aa82198c1b14cd1897cfd6a756))
* **material:** review findings on the depot screens ([895eb6e](https://github.com/cevi/conveniat-webpage/commit/895eb6e0390fedcaa1738133d26e749dfe9d460d))
* **offline:** answer the session check from the cache on a hanging network ([998cd47](https://github.com/cevi/conveniat-webpage/commit/998cd479bdf757a8e2c67d2cba51d257c74b3bab))
* **offline:** answer the session check from the cache on a hanging network ([6a77a43](https://github.com/cevi/conveniat-webpage/commit/6a77a43f7b538df3afad0c8a535faae0bcf88460))
* **offline:** cap the wait for an uncached page and keep the schedule deep-link fix ([c2dbfc1](https://github.com/cevi/conveniat-webpage/commit/c2dbfc1f71217cf1c91204b2fb4d6ecfa7dcc399))
* **offline:** clear cached pages only on an explicit logout, keep the app shell ([ddf3fb8](https://github.com/cevi/conveniat-webpage/commit/ddf3fb86fbeac1318d06b417f112fbbbda7b8f37))
* **offline:** clear the previous user's cached pages on logout ([6153e88](https://github.com/cevi/conveniat-webpage/commit/6153e8872904caa5c78b539d01486203f05510e9))
* **offline:** clear the previous user's cached pages on logout ([0eebfcc](https://github.com/cevi/conveniat-webpage/commit/0eebfcc445934b4b1c63c771af0c14eb8bb47905))
* **offline:** do not cache a session answer that lands after a logout ([984c817](https://github.com/cevi/conveniat-webpage/commit/984c817a67b42b68c7d4500fd14a2de33fb9554f))
* **offline:** forget the offline download when its content is deleted ([5e24834](https://github.com/cevi/conveniat-webpage/commit/5e248341581ec32d0615572880be110fcff2662b))
* **offline:** forget the offline download when its content is deleted ([8da7488](https://github.com/cevi/conveniat-webpage/commit/8da74880097fcefc3cb19cd3431348409fa2b37e))
* **offline:** give the 503 for an uncached page an empty body ([4c41594](https://github.com/cevi/conveniat-webpage/commit/4c41594bb675c45fa7e22ba1dc160c14cbf1fb23))
* **offline:** keep refreshing the cache on a slow network ([87c5929](https://github.com/cevi/conveniat-webpage/commit/87c5929dc25dad913299e93028c9693196e61d1e))
* **offline:** keep refreshing the cache on a slow network ([d8ed749](https://github.com/cevi/conveniat-webpage/commit/d8ed749b10ee61f3f7d4280ba22b8da6c2b840c3))
* **offline:** keep the saved query cache for a week ([3f2e4e0](https://github.com/cevi/conveniat-webpage/commit/3f2e4e0a442ac815d025666081feb90c912fd0ee))
* **offline:** keep the saved query cache for a week ([590659f](https://github.com/cevi/conveniat-webpage/commit/590659f635f47c876fd8037c65b174c523b742f2))
* **offline:** keep the saved query cache when a query waited offline ([238af83](https://github.com/cevi/conveniat-webpage/commit/238af839146026bd3085106bbc2b50e723087166))
* **offline:** keep the saved query cache when a query waited offline ([00bed50](https://github.com/cevi/conveniat-webpage/commit/00bed50cdf243cb84cb5d8b5456c58960e9db763))
* **offline:** load uncached pages as documents instead of waiting forever ([fbb2955](https://github.com/cevi/conveniat-webpage/commit/fbb2955061c258313466237a49f85dfe88df710f))
* **offline:** load uncached pages as documents instead of waiting forever ([a6dd8d0](https://github.com/cevi/conveniat-webpage/commit/a6dd8d0505e649fa947f462fb4214549ffb23004))
* **offline:** never abort the session check, only answer early from the cache ([8cb9299](https://github.com/cevi/conveniat-webpage/commit/8cb92996b2d886d127c45d607a77982d2911b5ff))
* **offline:** offer the download again after a logout and restart it cleanly ([57eedcf](https://github.com/cevi/conveniat-webpage/commit/57eedcf606fef0f3699610603d7e995401785633))
* **offline:** show the offline page for an uncached app page, not the dashboard ([558e920](https://github.com/cevi/conveniat-webpage/commit/558e9206fc26cd98121e428a1a612dfdeedcefec))
* **offline:** show the offline page for an uncached app page, not the dashboard ([13e6081](https://github.com/cevi/conveniat-webpage/commit/13e608155e7e7ade44436f35bd219cf86a1d193d))
* **offline:** stop inventing a session when none is cached ([baf1a8e](https://github.com/cevi/conveniat-webpage/commit/baf1a8e121475633d0f6f7070096b03f172f1306))
* **offline:** stop inventing a session when none is cached ([d42b066](https://github.com/cevi/conveniat-webpage/commit/d42b066f677bd78cd12222396e571a1e4d796aee))
* **offline:** tell a navigation from a same-page update by the referrer ([2e31a68](https://github.com/cevi/conveniat-webpage/commit/2e31a68470bc384453876a312f22b9ddb4c51028))
* **onboarding:** keep offering the download until it has run ([8e76bff](https://github.com/cevi/conveniat-webpage/commit/8e76bffbaa76a9e7b40f79089c70136a9138d3d1))
* **onboarding:** start offline when the dashboard is cached ([ae9812c](https://github.com/cevi/conveniat-webpage/commit/ae9812cf599c18b386483d0974d0c4615aa09c2e))
* **onboarding:** start offline when the dashboard is cached ([1249c01](https://github.com/cevi/conveniat-webpage/commit/1249c011469cf23bd7b2a714e0f648fb97234fb6))
* **push:** newest line first, sticky only for emergencies, close emergencies on read ([e13db36](https://github.com/cevi/conveniat-webpage/commit/e13db36f5cda9cf487fa0ed1b7e79c4cf691baae))
* **push:** no double alerts on retries, no lost lines, emergencies stand alone ([8a16140](https://github.com/cevi/conveniat-webpage/commit/8a1614021e41b62e9a955ae3223fc4a9c4fcb8db))
* **push:** tag the emergency alert under its chat too ([4db1d7b](https://github.com/cevi/conveniat-webpage/commit/4db1d7b5ed1008b9e35f1312b6a39f4929e3adc2))
* **pwa:** keep the page when the connection comes back ([4f93427](https://github.com/cevi/conveniat-webpage/commit/4f934271a0c78a899cbb5c9f29e5848ff6616c76))
* **pwa:** keep the page when the connection comes back ([0095d1f](https://github.com/cevi/conveniat-webpage/commit/0095d1f035c54f7933a0ef7521ab51cadf6c58e6))
* **pwa:** register the service worker with one set of options ([781966a](https://github.com/cevi/conveniat-webpage/commit/781966a5a178477e5688d1132805a2a9cd339ff6))
* **pwa:** register the service worker with one set of options ([74c1478](https://github.com/cevi/conveniat-webpage/commit/74c1478e36cb9446ea6aec07b7ff66ec84fc19fc))
* **pwa:** reload the offline page when the connection comes back ([30f47fb](https://github.com/cevi/conveniat-webpage/commit/30f47fbec04910c0aa0a87fdc467c7fdc0c83e88))
* **pwa:** reload the worker's inline offline page when the connection returns ([abfa62a](https://github.com/cevi/conveniat-webpage/commit/abfa62a94b22485c03bcb9e230af230579d5046f))
* **sw:** drop the previous build's RSC payloads when a new worker activates ([1152b5b](https://github.com/cevi/conveniat-webpage/commit/1152b5b8e45d45499179335f6d3264b7c507ab3d))
* **sw:** drop the previous build's RSC payloads when a new worker activates ([b073f94](https://github.com/cevi/conveniat-webpage/commit/b073f94f690992fb9a63544270c6b8df6f8b62b3))
* **sw:** keep prefetch responses out of the offline navigation cache ([cb742fb](https://github.com/cevi/conveniat-webpage/commit/cb742fb4962bbf9fe030cfd36bd6ac1f860d4540))
* **sw:** keep prefetch responses out of the offline navigation cache ([f6b6c5e](https://github.com/cevi/conveniat-webpage/commit/f6b6c5edf282582b2ee9ec6655dbbb9f6a7266d8))
* **sw:** leave the router's connectivity probe to the network ([0fe801d](https://github.com/cevi/conveniat-webpage/commit/0fe801df60eb4bde20da9a53c0691195f6d5ec29))
* **sw:** leave the router's connectivity probe to the network ([a9cbe4d](https://github.com/cevi/conveniat-webpage/commit/a9cbe4dc3c5d71ccab9144d00240de0f805acd87))
* **sw:** stop answering an offline CSRF request with a made-up token ([ba06b22](https://github.com/cevi/conveniat-webpage/commit/ba06b2238d681c6cb1e73235cde18e550552ef07))
* **sw:** stop answering an offline CSRF request with a token the server rejects ([67ab347](https://github.com/cevi/conveniat-webpage/commit/67ab347b27e45f3094f2a97569dcf4104ee73fc4))
* **tracing:** drop the /status health check from traces ([62f422e](https://github.com/cevi/conveniat-webpage/commit/62f422efea397f7afa65f4234617349a1bb20e5f))
* **tracing:** drop the /status health check from traces ([eab3ad7](https://github.com/cevi/conveniat-webpage/commit/eab3ad7ba768df14b756bebc0d804d50fe17a451))

## [1.25.0](https://github.com/cevi/conveniat-webpage/compare/v1.24.0...v1.25.0) (2026-09-29)


### Features

* **push:** trace push notifications from send to device ([2e69a0e](https://github.com/cevi/conveniat-webpage/commit/2e69a0edb86a007d0888b42164b56015bd9bf3fa))
* **push:** trace push notifications from send to device ([2dd51d2](https://github.com/cevi/conveniat-webpage/commit/2dd51d25f865d096d0c19b945be1db3e12d5b2c2))


### Bug Fixes

* **announcements:** push only after the announcement is validated and saved ([aa33f68](https://github.com/cevi/conveniat-webpage/commit/aa33f6825a5201cbac690ce3226dd642fbdf7195))
* **announcements:** push only after the announcement is validated and saved ([0e04eb6](https://github.com/cevi/conveniat-webpage/commit/0e04eb6478e6120ac644562bb4563276c8d507ca))
* **push:** cut long messages to a preview so the push is delivered ([6166625](https://github.com/cevi/conveniat-webpage/commit/6166625140067606e490935cc53c99b5098b6a17))
* **push:** cut long messages to a preview so the push is delivered ([508434d](https://github.com/cevi/conveniat-webpage/commit/508434d5eca0160b0e2e0b50390de662e3929f6f))
* **push:** keep WebKit from revoking subscriptions after suppressed pushes ([abc9108](https://github.com/cevi/conveniat-webpage/commit/abc9108d80662a306a53619e16f6ae43d7a367a8))
* **push:** keep WebKit from revoking subscriptions after suppressed pushes ([ae2fcdc](https://github.com/cevi/conveniat-webpage/commit/ae2fcdc0af8132b410e72226e5b873af39b7767a))
* **push:** logout ends this device's push subscriptions ([597598b](https://github.com/cevi/conveniat-webpage/commit/597598be627b674c32c761ffb5602044378d910a))
* **push:** logout ends this device's push subscriptions ([f2e840d](https://github.com/cevi/conveniat-webpage/commit/f2e840d559e6be0cc4cbf20249bebbfc41632987))
* **push:** report subscriptions the browser renews or a VAPID key change strands ([5939923](https://github.com/cevi/conveniat-webpage/commit/5939923585294bee9b2071a879d1af9e6851479f))
* **push:** report subscriptions the browser renews or a VAPID key change strands ([d605208](https://github.com/cevi/conveniat-webpage/commit/d605208017d44f84f21ecde5996f42dc85dd1f1e))
* **push:** stop deleting web push subscriptions on every boot ([84fe4d3](https://github.com/cevi/conveniat-webpage/commit/84fe4d32041de0a6296058658c848a416cc5605e))
* **push:** stop deleting web push subscriptions on every boot ([a93aae7](https://github.com/cevi/conveniat-webpage/commit/a93aae7af8a78c85a520ca48b593ee879b48b8bc))
* **push:** turning native push off survives app restarts ([5096288](https://github.com/cevi/conveniat-webpage/commit/509628858b37432c0928bdccf8b84cd760558d1b))
* **push:** turning native push off survives app restarts ([a100e6c](https://github.com/cevi/conveniat-webpage/commit/a100e6c214fb28ab8266276805ab34e87c096802))
* **sw:** keep repeated-slash API paths out of the runtime caches ([6c5cb09](https://github.com/cevi/conveniat-webpage/commit/6c5cb094d042fdf2c427c5153fb3532b68c43183))

## [1.24.0](https://github.com/cevi/conveniat-webpage/compare/v1.23.1...v1.24.0) (2026-09-28)


### Features

* **forms:** order materials in steps ([09d959e](https://github.com/cevi/conveniat-webpage/commit/09d959e843c8dc1bddeff889df9d3a9718a4ab51))
* **forms:** order materials in steps ([2a55509](https://github.com/cevi/conveniat-webpage/commit/2a555092feeca981aebfb2a2770c82dad1bd93a3))
* **material:** order step for articles ([d5f9074](https://github.com/cevi/conveniat-webpage/commit/d5f9074eba07a2e6f55bee3cb9147fd2a56527ec))
* **material:** order step for articles ([e78f180](https://github.com/cevi/conveniat-webpage/commit/e78f180662c8b1a9c8e649cbaf4e73f2dd524c83))


### Bug Fixes

* **push:** keep links to another origin, like con27.ch, in native pushes ([349de88](https://github.com/cevi/conveniat-webpage/commit/349de886fdf72d9fc337ac2259e3887fd3be4879))
* **push:** keep links to another origin, like con27.ch, in native pushes ([223ebe3](https://github.com/cevi/conveniat-webpage/commit/223ebe326d9efdfeeeec4a31e59c21c881325826))
* **push:** open links to another origin, like con27.ch, as they are ([0ca2bc9](https://github.com/cevi/conveniat-webpage/commit/0ca2bc9a67557cc6a9c38eaf769127ee28c81f01))
* **push:** open links to another origin, like con27.ch, as they are ([1e02c5a](https://github.com/cevi/conveniat-webpage/commit/1e02c5a6f4b6d7b9f31defb67a4f725362d2ee2a))
* **sw:** leave plain API requests to the browser ([c90cd1b](https://github.com/cevi/conveniat-webpage/commit/c90cd1b45de94eae96b05f756dee69a300663481))
* **sw:** leave plain API requests to the browser ([8158c92](https://github.com/cevi/conveniat-webpage/commit/8158c92441dee90172578c3863cccc9ff685c70d))

## [1.23.1](https://github.com/cevi/conveniat-webpage/compare/v1.23.0...v1.23.1) (2026-09-28)


### chore

* release dev into main ([4bec3c4](https://github.com/cevi/conveniat-webpage/commit/4bec3c48291478ddbdc3e561388585667532c9fd))

## [1.23.0](https://github.com/cevi/conveniat-webpage/compare/v1.22.1...v1.23.0) (2026-09-28)


### Features

* **billing:** ask for a reason when cancelling, and name the cancelled bill ([a3a0942](https://github.com/cevi/conveniat-webpage/commit/a3a094253eb5c0afc185de9ac5c5452190e287f7))
* **billing:** call a cancelled registration Storniert, like the action that cancels it ([739803b](https://github.com/cevi/conveniat-webpage/commit/739803b3b679aa2b81a51236b44e23cead3ec8d7))
* **billing:** finance overview lists every bill, replaced and cancelled ones marked ([208ad97](https://github.com/cevi/conveniat-webpage/commit/208ad97d19c6f26ecf3f8c1f7636c47d1c7a9ece))
* **billing:** finance overview lists every bill, replaced and cancelled ones marked ([cf54a84](https://github.com/cevi/conveniat-webpage/commit/cf54a84d79699d05931dc11684b12822ec4e73f6))
* **billing:** reason for Stornieren, and never cancel a bill from an incomplete Cevi.DB read ([affbdc7](https://github.com/cevi/conveniat-webpage/commit/affbdc7f448ab4de73f0b47539fd4efb87a2a301))
* **billing:** Stornogrund shows the reason given for Stornieren ([9335a9d](https://github.com/cevi/conveniat-webpage/commit/9335a9d14229f85b8f917691a4e8cac9a31dc7bf))


### Bug Fixes

* **billing:** read every Cevi.DB page and refuse an incomplete participation list ([28c85b6](https://github.com/cevi/conveniat-webpage/commit/28c85b6b36b3ac873c44b2c99c30f5135d222303))
* **offline:** refresh persisted data when a screen opens and on Update ([6e38768](https://github.com/cevi/conveniat-webpage/commit/6e387684b4f7b8149c0aa3e8ea2414562d2156fb))
* **offline:** refresh persisted data when a screen opens and on Update ([5327ba0](https://github.com/cevi/conveniat-webpage/commit/5327ba07708f95cfd53c6444f2c8e24361732d8a))

## [1.22.1](https://github.com/cevi/conveniat-webpage/compare/v1.22.0...v1.22.1) (2026-09-28)


### Bug Fixes

* **auth:** a visitor without a session is no user, null, as Payload expects ([e6ab1ab](https://github.com/cevi/conveniat-webpage/commit/e6ab1ab28b4e5a78357b9e4f778f3fff2975124e))
* **auth:** a visitor without a session is no user, null, as Payload expects ([131857c](https://github.com/cevi/conveniat-webpage/commit/131857cefc0c207fe3e2191f2961f5d6c2b1143e))
* **forms:** a Hof dashboard form can publish the files of approved submissions ([e3000a6](https://github.com/cevi/conveniat-webpage/commit/e3000a6cc23c0e7153ee0d320305a3ba49cc901c))
* **forms:** a Hof dashboard form can publish the files of approved submissions ([342d042](https://github.com/cevi/conveniat-webpage/commit/342d0423f1397337d8f95e6f2353dadd43e86769))

## [1.22.0](https://github.com/cevi/conveniat-webpage/compare/v1.21.0...v1.22.0) (2026-09-28)


### Features

* **chat:** cap the size of groups participants create ([8e7b9b1](https://github.com/cevi/conveniat-webpage/commit/8e7b9b1a952b077782862241708931d5f98f2c38))
* **chat:** cap the size of groups participants create ([e3e067a](https://github.com/cevi/conveniat-webpage/commit/e3e067a091649c188417a0113b799851daa2ede1))
* **hof-dashboard:** Hof ZIP holds a PDF of every submission, files named by version ([e8f6111](https://github.com/cevi/conveniat-webpage/commit/e8f6111fb4ae1e4af7f3ba69c93e81f35432e355))
* **hof-dashboard:** Hof ZIP holds a PDF of every submission, files named by version ([46f9ed8](https://github.com/cevi/conveniat-webpage/commit/46f9ed89db634b0f7c1a2fe124f2ee3c1dce7bc5))


### Bug Fixes

* **chat:** desktop chat sits below the top-nav header, without empty margins ([4a2441d](https://github.com/cevi/conveniat-webpage/commit/4a2441d29a713c6a5acc3acba74130cba0c37314))
* **chat:** long links wrap inside the bubble and the reaction bar stays on top ([4f894e8](https://github.com/cevi/conveniat-webpage/commit/4f894e89636741b2967ccf2e8ed18f60c6a4d59a))
* **chat:** message bubble wrapping, italics in links, reaction bar and desktop layout ([e9dd0aa](https://github.com/cevi/conveniat-webpage/commit/e9dd0aa72127c2a6192ed5d34e7dd574d8252d24))
* **chat:** rate-limit chat writes and narrow who a reply notifies ([6e52481](https://github.com/cevi/conveniat-webpage/commit/6e52481a8d5ead53d678c96ea49f2cd8639f9ec1))
* **chat:** rate-limit chat writes and narrow who a reply notifies ([32c307b](https://github.com/cevi/conveniat-webpage/commit/32c307b374abedd9099283a8ccf2c291ac345eb4))
* **chat:** refuse an oversized group in the user's language ([6c95d3c](https://github.com/cevi/conveniat-webpage/commit/6c95d3c28cab025ec8f65039d5557acfa59bb08a))
* **chat:** underscores in links and file names no longer turn into italics ([e50ea80](https://github.com/cevi/conveniat-webpage/commit/e50ea800e4ab764f384a8aa9b4269dae64a8d309))
* **forms:** answers can no longer expand into approval links in mails ([5254ff5](https://github.com/cevi/conveniat-webpage/commit/5254ff5de5e23399c59e7b9e1079c9d5a7d64d3a))
* **forms:** answers can no longer expand into approval links in mails ([9477022](https://github.com/cevi/conveniat-webpage/commit/9477022327327b9a8d44e244ae47c8a7995b5fc1))
* **forms:** form files live in their own bucket under random keys ([88c4cdc](https://github.com/cevi/conveniat-webpage/commit/88c4cdc1a4e2de45a960a732e9acf9c2e69fc163))
* **forms:** form files live in their own bucket under random keys ([8ac4cd4](https://github.com/cevi/conveniat-webpage/commit/8ac4cd4b8e94d710eba72ab7c120b94c8a215ce5))
* **forms:** read an uploaded file's type from its bytes, download what could run ([fc71515](https://github.com/cevi/conveniat-webpage/commit/fc715158930ebc87fb6f262a8f66e4dc5a5cfe23))
* **forms:** read an uploaded file's type from its bytes, download what could run ([f2e54bb](https://github.com/cevi/conveniat-webpage/commit/f2e54bb328d622a9457e787d2e75a736fb0ab872))
* **hitobito:** log Cevi.DB requests at debug, with structured attributes ([5d50368](https://github.com/cevi/conveniat-webpage/commit/5d50368ed9d48fc02e4742fbe4d31cd87fa93f32))
* **hitobito:** log Cevi.DB requests at debug, with structured attributes ([15c187b](https://github.com/cevi/conveniat-webpage/commit/15c187bd333d5e7200c623902e39a2a14a4b7783))
* **hof-dashboard:** answers show a checkbox's rich-text label, not its field name ([750be6a](https://github.com/cevi/conveniat-webpage/commit/750be6a8b57e02822b9420ee78e5d3d418ae4675))
* **hof-dashboard:** answers show a checkbox's rich-text label, not its field name ([2586595](https://github.com/cevi/conveniat-webpage/commit/2586595c53fec0186c1c9ae55664b524b85f9781))
* **hof-dashboard:** overview list no longer stretches the page below the footer ([2ad8c6e](https://github.com/cevi/conveniat-webpage/commit/2ad8c6e8a9d0a92eade9a77bc8579e96cdce3e55))
* **hof-dashboard:** overview list no longer stretches the page below the footer ([dac3e66](https://github.com/cevi/conveniat-webpage/commit/dac3e667e3e83b312570f5c07c9ef098cc4ae236))
* **menu:** move top-level items that do not fit into a "Mehr" menu ([f58b556](https://github.com/cevi/conveniat-webpage/commit/f58b5560bd77f249a9a84ecdbcd050dfd47ce920))
* **menu:** move top-level items that do not fit into a "Mehr" menu ([68b7684](https://github.com/cevi/conveniat-webpage/commit/68b768489632945e5805da96abe958d764e87ec0))
* **push:** report and prune web push subscriptions the push service rejects ([902074e](https://github.com/cevi/conveniat-webpage/commit/902074e4cae726f02a38028e7f5e6784be0d2d1c))
* **push:** report and prune web push subscriptions the push service rejects ([e904300](https://github.com/cevi/conveniat-webpage/commit/e904300f78dbf7d8d8642155ebee504881b65b6b))


### Performance

* **chat:** stop background pings and duplicate refetches ([515c3e5](https://github.com/cevi/conveniat-webpage/commit/515c3e56bf1a259f478341a82b476882a643d840))
* **chat:** stop background pings and duplicate refetches ([ef0bf9e](https://github.com/cevi/conveniat-webpage/commit/ef0bf9e335db2fd51a67989c9d257dd9ab9530bf))

## [1.21.0](https://github.com/cevi/conveniat-webpage/compare/v1.20.0...v1.21.0) (2026-09-28)


### Features

* **chat:** leave group chats and confirm destructive swipes ([9c9eed0](https://github.com/cevi/conveniat-webpage/commit/9c9eed04aa3f538a9afde2113c0e0e0098ffe086))
* **chat:** leave group chats and confirm destructive swipes ([2b0f092](https://github.com/cevi/conveniat-webpage/commit/2b0f092c306050dc349453ba99196ea042253713))
* **hof-dashboard:** an overview of every Hof, and accepting an area at once ([059ca0d](https://github.com/cevi/conveniat-webpage/commit/059ca0db6230e00f8e8fe6b2f8e91d9903fbd074))
* **hof-dashboard:** an overview of every Hof, and accepting an area at once ([421e8b2](https://github.com/cevi/conveniat-webpage/commit/421e8b283ea7f9fdd482f1cd2cc99d64d245dea1))
* **hof-dashboard:** download everything a Hof handed in as a ZIP ([37caafe](https://github.com/cevi/conveniat-webpage/commit/37caafeb5f4769c0739e8ee61715e5da1784a7f4))
* **hof-dashboard:** download everything a Hof handed in as a ZIP ([b0353de](https://github.com/cevi/conveniat-webpage/commit/b0353de3403df501c811021c808558bb15df9ae5))
* **map:** open the camp map rotated along the valley ([aad74ec](https://github.com/cevi/conveniat-webpage/commit/aad74ec89ca751ad9f0e5b2a90120a12a9fc7977))
* **map:** open the camp map rotated along the valley ([6f8218b](https://github.com/cevi/conveniat-webpage/commit/6f8218bb7c7010f5b43c13de44c44a3886601227))
* **map:** paint the camp map as a watercolour plan ([7b8e51f](https://github.com/cevi/conveniat-webpage/commit/7b8e51f55030377ac01961ec8749e4067bf5acc4))
* **map:** paint the camp map as a watercolour plan ([4424e70](https://github.com/cevi/conveniat-webpage/commit/4424e70098f211bb033c84fb71faccd4c4187b5c))


### Bug Fixes

* **announcements:** remove unauthenticated debug route ([dc0c04d](https://github.com/cevi/conveniat-webpage/commit/dc0c04d9cd4ed3eb73a7ecd0c984927248f632ee))
* **chat:** deduplicate read events and index thread replies ([9fab137](https://github.com/cevi/conveniat-webpage/commit/9fab1372d77ec5388f39b0728656e5c51b58a340))
* **chat:** deduplicate read events and index thread replies ([f6d9b89](https://github.com/cevi/conveniat-webpage/commit/f6d9b8904d9154e899906951cea1bca44edc54d3))
* **chat:** end a removed member's live stream ([0675f2b](https://github.com/cevi/conveniat-webpage/commit/0675f2b4c045ea4d00371754e46b02d55d951856))
* **chat:** end a removed member's live stream ([3a80121](https://github.com/cevi/conveniat-webpage/commit/3a801214ae6facb36a53c38bb29bafd12697b4e0))
* **chat:** end the chat-list refetch storm ([21a21d9](https://github.com/cevi/conveniat-webpage/commit/21a21d9c588e89ae76fa3bf4abbff0fe5bc976b1))
* **chat:** end the chat-list refetch storm ([401a904](https://github.com/cevi/conveniat-webpage/commit/401a904aeebf72a5cc6aee655c84a3b72a04b973))
* **chat:** offline outbox keeps messages on transient failures ([1f2bc0a](https://github.com/cevi/conveniat-webpage/commit/1f2bc0a5b112dce32cc587c9c048df558bb7b731))
* **chat:** offline outbox keeps messages on transient failures ([1a26241](https://github.com/cevi/conveniat-webpage/commit/1a26241c81e2e7d13edfeb5bcd5d0c70c921092c))
* **chat:** only server code creates system and alert messages ([8a5ebc3](https://github.com/cevi/conveniat-webpage/commit/8a5ebc3cb4205799e09460ad58c53f8c6cf6f467))
* **chat:** only server code creates system and alert messages ([5ae1f4b](https://github.com/cevi/conveniat-webpage/commit/5ae1f4b93fb71b27ab10fc00922ea7eb4c85599f))
* **chat:** publish realtime events and pushes only after the transaction commits ([2bdddfc](https://github.com/cevi/conveniat-webpage/commit/2bdddfc466faa8da0e6c4f6c3eaf310be8a8b3b2))
* **chat:** publish realtime events and pushes only after the transaction commits ([9d4c7ca](https://github.com/cevi/conveniat-webpage/commit/9d4c7ca78fd7703c2067afbc976138d2d2550836))
* **chat:** queue the full send, per user, before the request goes out ([cfa3817](https://github.com/cevi/conveniat-webpage/commit/cfa381701e9c71042a9f87b35561b0c08b6d9d33))
* **chat:** queue the full send, per user, before the request goes out ([f4523d5](https://github.com/cevi/conveniat-webpage/commit/f4523d5f5b4af56fa63e5f935cfe5c51fe993033))
* **chat:** reject writes to archived chats on the server ([b8172b2](https://github.com/cevi/conveniat-webpage/commit/b8172b2cce2ab6b98c5390184f0b2eaf3798676b))
* **chat:** reject writes to archived chats on the server ([54c8a07](https://github.com/cevi/conveniat-webpage/commit/54c8a07e9f7cece2c422e4e97586e8898a8b7e97))
* **emails:** record and resend the plain-text body of outgoing emails ([587118a](https://github.com/cevi/conveniat-webpage/commit/587118a038cad08c0b19dc27f82890c67e1c1d10))
* **emails:** record and resend the plain-text body of outgoing emails ([e9f46e4](https://github.com/cevi/conveniat-webpage/commit/e9f46e4e438d10421d09433de543b27820ccecac))
* **hoefe:** sync renames Höfe and removes those whose group left Cevi.DB ([bd318e3](https://github.com/cevi/conveniat-webpage/commit/bd318e31d19e69faf40dfd59ffbf6b64fd3a7960))
* **hoefe:** sync renames Höfe and removes those whose group left Cevi.DB ([921b024](https://github.com/cevi/conveniat-webpage/commit/921b02430d9c6654743de88e5b1f356c16ce38a4))
* **payload-cms:** align poster hero text with the page body ([ecc6377](https://github.com/cevi/conveniat-webpage/commit/ecc6377350cda4f9224710b388618a4a606089f9))
* **payload-cms:** align poster hero text with the page body ([5957024](https://github.com/cevi/conveniat-webpage/commit/595702464b60cc4e95907c7a73bb182516b5e0bf))
* **schedule:** accept organisers populated without an email ([ea2cca0](https://github.com/cevi/conveniat-webpage/commit/ea2cca0828ad16a08a071720a9cad6b7df2ff5bb))
* **schedule:** accept organisers populated without an email ([0a6a896](https://github.com/cevi/conveniat-webpage/commit/0a6a896791768e986b1b995e0f4b08a59be3ce3d)), closes [#1969](https://github.com/cevi/conveniat-webpage/issues/1969)
* **settings:** profile picture actions unfold in place instead of floating ([3ca15eb](https://github.com/cevi/conveniat-webpage/commit/3ca15eb57b96256711a174adefc506d51b68fc6e))
* **settings:** profile picture actions unfold in place instead of floating ([be0c1dc](https://github.com/cevi/conveniat-webpage/commit/be0c1dc09dad7a2734c06180935547d4be8caec0))

## [1.20.0](https://github.com/cevi/conveniat-webpage/compare/v1.19.1...v1.20.0) (2026-09-27)


### Features

* **chat:** mark a Hof's AVP in the address book and chat ([1f10d20](https://github.com/cevi/conveniat-webpage/commit/1f10d20ca8b3fdd91206e966c03e5b73ea113982))
* **chat:** mark a Hof's AVP in the address book and chat ([fc5bd4e](https://github.com/cevi/conveniat-webpage/commit/fc5bd4e7494384e7be7313ef86bd434a58726327))
* **chat:** pin announcement channels to the top of the chat overview ([31dfc93](https://github.com/cevi/conveniat-webpage/commit/31dfc93065b886ca60874544441f47cb14f96b1e))
* **chat:** pin announcement channels to the top of the chat overview ([0b1f718](https://github.com/cevi/conveniat-webpage/commit/0b1f718c3460bc7e278c7f12354cf35e5787e91e))
* **chat:** restrict the contact list to Hof, scanned contacts and leaders ([a118138](https://github.com/cevi/conveniat-webpage/commit/a1181383f0311340b81ccebcfe9ac6829f7e4999))
* **chat:** restrict the contact list to Hof, scanned contacts and leaders ([b2d9588](https://github.com/cevi/conveniat-webpage/commit/b2d9588ed3dddda3675604d1751b01daae291e15))
* **chat:** two-letter initials avatars on a colour per person ([7c107ea](https://github.com/cevi/conveniat-webpage/commit/7c107ea4f2035525348365e3820ac554d6e3ae80))
* **chat:** two-letter initials avatars on a colour per person ([2705500](https://github.com/cevi/conveniat-webpage/commit/2705500f7dc4e4e1446b1dabe7c801e85e40c2b8))
* **settings:** profile pictures uploaded in the app ([b2bf9f0](https://github.com/cevi/conveniat-webpage/commit/b2bf9f0d4e3d3539c94119bce745fbc1ec0e19e7))
* **settings:** profile pictures uploaded in the app ([1c606e9](https://github.com/cevi/conveniat-webpage/commit/1c606e9326a00b15ca7a8012e766dcddf6505ffd))


### Bug Fixes

* **chat:** a scanned QR code opens a single chat ([7c2076c](https://github.com/cevi/conveniat-webpage/commit/7c2076c5e77da096d9f4e78909bc2352b747087d))
* **chat:** a scanned QR code opens a single chat ([4777eac](https://github.com/cevi/conveniat-webpage/commit/4777eacd1b8ce1eb3f5ee6282e02d657b94fb511))
* **chat:** image links only for members, only for the chat's own images ([22276e9](https://github.com/cevi/conveniat-webpage/commit/22276e9890ef3d1e2cdb6678072e09f9c9fc3e15))
* **chat:** image links only for members, only for the chat's own images ([1bd8ad0](https://github.com/cevi/conveniat-webpage/commit/1bd8ad0804a83cdf53edb05aa7145f3e5474fcfe))
* **chat:** members can delete archived chats ([45b376f](https://github.com/cevi/conveniat-webpage/commit/45b376fc6ffe16477a947fa7b99cb9bc354f136e))
* **chat:** members can delete archived chats ([1970dc9](https://github.com/cevi/conveniat-webpage/commit/1970dc989e4a2f4bcac4e71aa2979f12ff195765))
* **emergency:** simultaneous alerts both open a case, the piket is woken after commit ([503dcc4](https://github.com/cevi/conveniat-webpage/commit/503dcc409f6e38b2c0bea61b9fd2ba9c638b6030))
* **emergency:** simultaneous alerts both open a case, the piket is woken after commit ([b07e3ee](https://github.com/cevi/conveniat-webpage/commit/b07e3ee517e9db50c42ec49d797a525dc426cb39))
* **forms:** senders cannot set job links or mail results on a submission ([c84980c](https://github.com/cevi/conveniat-webpage/commit/c84980c3b4cf66bb5e00d5e3d893bf960bef172e))
* **forms:** senders cannot set job links or mail results on a submission ([089a789](https://github.com/cevi/conveniat-webpage/commit/089a78948b979654850afd5e68f460aaae7a4397))
* **settings:** show the user's Hof and Quartier from the registration ([b4cca05](https://github.com/cevi/conveniat-webpage/commit/b4cca050d145b1fea78e750f998c8b20a67b89fe))
* **settings:** show the user's Hof and Quartier from the registration ([4a7b90c](https://github.com/cevi/conveniat-webpage/commit/4a7b90c0ac92942ff96a79226bf91df2591151d3))

## [1.19.1](https://github.com/cevi/conveniat-webpage/compare/v1.19.0...v1.19.1) (2026-09-27)


### Bug Fixes

* **funktionen:** the sync button runs the sync and shows its progress ([3c5fc9a](https://github.com/cevi/conveniat-webpage/commit/3c5fc9aacca3878f52fdfeba641e409f94c379a3))
* **funktionen:** the sync button runs the sync and shows its progress ([802799a](https://github.com/cevi/conveniat-webpage/commit/802799abd08cddcf90f5c403c0d2eabf88afe581))
* **hof-dashboard:** balance the lines of a form's description ([fb6a670](https://github.com/cevi/conveniat-webpage/commit/fb6a67040bd75e2f15fed457b861021507d5bd72))
* **hof-dashboard:** balance the lines of a form's description ([f4c7edc](https://github.com/cevi/conveniat-webpage/commit/f4c7edcd59a64af9d0375b6d6460f709b97e996f))

## [1.19.0](https://github.com/cevi/conveniat-webpage/compare/v1.18.1...v1.19.0) (2026-09-27)


### Features

* **chat:** show and search the Hof in the address book ([c72eb12](https://github.com/cevi/conveniat-webpage/commit/c72eb1254f5e413d09c59667637a1337dee7aa2d))
* **chat:** show the Hof of the participants in the chat details ([15a5ea0](https://github.com/cevi/conveniat-webpage/commit/15a5ea0eaa648c202443e85cc9863000e65beffd))
* **hoefe:** Quartiere in the CMS, each Hof placed in one ([20eaf43](https://github.com/cevi/conveniat-webpage/commit/20eaf43c9210b3138b68237c54937222a02f720d))
* **hof-dashboard:** the Ressorts Infrastruktur and Programm review the Höfe ([851f76c](https://github.com/cevi/conveniat-webpage/commit/851f76cb551107257d3c1bb82f731d70ec654e49))
* **hof-dashboard:** the Ressorts Infrastruktur and Programm review the Höfe ([0c36f1c](https://github.com/cevi/conveniat-webpage/commit/0c36f1c042500d649ce7e17967a47c0946f28b51))
* **users:** camp functions synced from Cevi.DB ([70338d9](https://github.com/cevi/conveniat-webpage/commit/70338d931a9a80b4dc56b5932611567dc2d06f87))
* **users:** camp functions synced from Cevi.DB ([7858535](https://github.com/cevi/conveniat-webpage/commit/7858535ad3c57b16b55c402e215818f18fb134d9))
* **users:** link users to their Höfe from the registrations ([b7233f8](https://github.com/cevi/conveniat-webpage/commit/b7233f873b611f32f6b7d5acc6194f5ed5bbfc37))


### Bug Fixes

* **funktionen:** fail safe on bad Cevi.DB answers, log every sync ([0d57a2f](https://github.com/cevi/conveniat-webpage/commit/0d57a2f3d76eff277f51db6267863ea063c0843c))
* **hitobito:** never send Cevi.DB credentials to another origin ([ecf8428](https://github.com/cevi/conveniat-webpage/commit/ecf8428806fd7f27e694b57baa952d2fb5317992))
* **hof-dashboard:** browser back returns to the tab the user came from ([#1932](https://github.com/cevi/conveniat-webpage/issues/1932)) ([0826f47](https://github.com/cevi/conveniat-webpage/commit/0826f473a250b6a921e78fb1f31f1749a56ceed4))
* **hof-dashboard:** name the Hof's responsible people from Cevi.DB ([#1933](https://github.com/cevi/conveniat-webpage/issues/1933)) ([49daf5a](https://github.com/cevi/conveniat-webpage/commit/49daf5abdfe2000e145d3ec5a3155c7f7287613d))
* review findings on the Hof and functions stack ([9055a64](https://github.com/cevi/conveniat-webpage/commit/9055a64736aea35780e510a16f633b9019f1fa9a))

## [1.18.1](https://github.com/cevi/conveniat-webpage/compare/v1.18.0...v1.18.1) (2026-09-27)


### Bug Fixes

* **billing:** the Cevi.DB sync button shows again for the billing team ([#1925](https://github.com/cevi/conveniat-webpage/issues/1925)) ([e809d66](https://github.com/cevi/conveniat-webpage/commit/e809d66f7f32289a9e5c1f5ff87e86b662e7b40d))

## [1.18.0](https://github.com/cevi/conveniat-webpage/compare/v1.17.1...v1.18.0) (2026-09-27)


### Features

* **hof-dashboard:** Hof dashboard built on Payload forms ([#1921](https://github.com/cevi/conveniat-webpage/issues/1921)) ([048680a](https://github.com/cevi/conveniat-webpage/commit/048680a35a1089f3a0267437de5339b2dfa4377e))


### Bug Fixes

* **admin:** the material team sees only the depot setup in the admin panel ([525f73a](https://github.com/cevi/conveniat-webpage/commit/525f73af35e5a90cb2cdc7b15efc7513915ada80))
* **admin:** the material team sees only the depot setup in the admin panel ([4d0e896](https://github.com/cevi/conveniat-webpage/commit/4d0e8967be7f5b4fc19984a76db83acd7c377cbc))
* **material:** depot tabs stick right below the header on wide screens ([02228f7](https://github.com/cevi/conveniat-webpage/commit/02228f79b630725e9f6491246b57695d13979acd))
* **material:** the basket says what is free while it is filled ([084d085](https://github.com/cevi/conveniat-webpage/commit/084d085dbd27e8cca43769f55a82afdbf8f00414))

## [1.17.1](https://github.com/cevi/conveniat-webpage/compare/v1.17.0...v1.17.1) (2026-09-26)


### Bug Fixes

* **announcements:** require preview access for the announcement preview ([0cca3b2](https://github.com/cevi/conveniat-webpage/commit/0cca3b252df10a192a3e5612b985becf09de199b))
* **chat:** chat details and single messages only for members ([e1954e3](https://github.com/cevi/conveniat-webpage/commit/e1954e359e05e04d643605d8d29c042f1a75e81f))
* **chat:** chat details and single messages only for members ([e22ae65](https://github.com/cevi/conveniat-webpage/commit/e22ae655078cb0c370c7a69d8cc2fd1548d05734))
* **chat:** only admins list the support chats ([99a1fa6](https://github.com/cevi/conveniat-webpage/commit/99a1fa6404e0b272611ca6638ffe3f71f58d5f9d))
* **chat:** only admins list the support chats ([6995e85](https://github.com/cevi/conveniat-webpage/commit/6995e851fe44dc93f26daa5ec795375f11b2b15f))
* **cms:** populate only what rendering needs for forms and pages ([28e0aad](https://github.com/cevi/conveniat-webpage/commit/28e0aade74034692158e92db3e5c43de0b87b4f7))
* **cms:** populate only what rendering needs for forms and pages ([b3f9d83](https://github.com/cevi/conveniat-webpage/commit/b3f9d83fcc83ea51e3555833f2c463c20ef8d5db))
* **cookie-banner:** render above the desktop side panel ([633f732](https://github.com/cevi/conveniat-webpage/commit/633f732a0e973233f0252121a5bd79802d1a6897))
* **cookie-banner:** render above the desktop side panel ([cb83651](https://github.com/cevi/conveniat-webpage/commit/cb836515576078d5a0a0836ecc4dc0232d8f01b9))
* **emergency:** return only the fields emergency cards render ([5912020](https://github.com/cevi/conveniat-webpage/commit/5912020c00a10a039a83eb2893df879ace6f9cd2))
* **emergency:** return only the fields emergency cards render ([7fabea1](https://github.com/cevi/conveniat-webpage/commit/7fabea150bb002e136aba291e33fa2a99ad3fa23))
* **forms:** export submissions only to who may read them ([6829b55](https://github.com/cevi/conveniat-webpage/commit/6829b554febc14ef32d140e96b015009c98301ca))
* **forms:** export submissions only to who may read them ([16d8646](https://github.com/cevi/conveniat-webpage/commit/16d864644f50d65fdbee742d7a543d1598972f6f))
* **forms:** require an approved submission or editor access for form files ([e9597ec](https://github.com/cevi/conveniat-webpage/commit/e9597ec10a084d3d8e5b0f2fadb0bcbe19397e2e))
* **forms:** require an approved submission or editor access for form files ([33fe3bd](https://github.com/cevi/conveniat-webpage/commit/33fe3bdec08494277a85b44ab6b0bc51b7e300d9))
* **forms:** show approved submissions without their private fields ([0dce7d5](https://github.com/cevi/conveniat-webpage/commit/0dce7d58f4b48cc3a005a7f2dbcdf9ee2c3d69b8))
* **forms:** show approved submissions without their private fields ([24b2641](https://github.com/cevi/conveniat-webpage/commit/24b264192a25b53968a8dca35eb68fba734ad5d1))
* **helper-shifts:** keep internal notes out of the public API ([a6fb391](https://github.com/cevi/conveniat-webpage/commit/a6fb3914b6040451bdcc44e39d2dcce37c5df7fb))
* **helper-shifts:** keep internal notes out of the public API ([f902e04](https://github.com/cevi/conveniat-webpage/commit/f902e0473e495d5b2caa27c117e9487d3ce085ed))
* **map:** load the MapLibre worker from a self-hosted bundle ([304afa6](https://github.com/cevi/conveniat-webpage/commit/304afa66947218e8122572cebe408f74fea6c6fc))
* **search:** send only permitted results to the browser ([b58eff5](https://github.com/cevi/conveniat-webpage/commit/b58eff5f8c7b92c4b56cf39f8c9e3726a0d952a8))
* **users:** populate only the name when another document links a user ([3f23f82](https://github.com/cevi/conveniat-webpage/commit/3f23f82459a659cc122d64b51a8db56b9ef07821))

## [1.17.0](https://github.com/cevi/conveniat-webpage/compare/v1.16.0...v1.17.0) (2026-09-26)


### Features

* **announcements:** publish every language at once, with a single push ([a6d0742](https://github.com/cevi/conveniat-webpage/commit/a6d0742eb18a40d398a260e75f341ea2e1110a38))
* **announcements:** publish every language at once, with a single push ([86ab276](https://github.com/cevi/conveniat-webpage/commit/86ab2762af80ae040fe7509eb21dc0320be74cab))
* **announcements:** show push delivery, taps and chat reads on the announcement ([cdd128d](https://github.com/cevi/conveniat-webpage/commit/cdd128dc95d82ad9f1bf694166128109b5e7c0ce))
* **announcements:** show push delivery, taps and chat reads on the announcement ([bc5027a](https://github.com/cevi/conveniat-webpage/commit/bc5027a7f85d2ece4184c5a6658b1b5fd27443c7))
* **billing:** move the Höfe into a shared collection ([973c928](https://github.com/cevi/conveniat-webpage/commit/973c92830924dfe40496bd68a3436bdb1cd8dc75))
* **billing:** move the Höfe into a shared collection ([dbd4c2a](https://github.com/cevi/conveniat-webpage/commit/dbd4c2a7ee4bb3c423538d32f22a825e289cdaa5))
* **material:** book loans on a Hof instead of a department ([775d1dd](https://github.com/cevi/conveniat-webpage/commit/775d1ddae7601f7d60c6e9fd01cc38ebdfb773da))
* **material:** four screens for the counter: overview, hand out, take back, inventory ([6effa5b](https://github.com/cevi/conveniat-webpage/commit/6effa5bdf335b694995bb992687450add80332d4))
* **material:** Höfe request material and announce returns ([9729450](https://github.com/cevi/conveniat-webpage/commit/97294506a57ed19d62e5dc433e1d14b8d94169fb))
* **material:** material depot for reservations, loans and returns ([48f1e44](https://github.com/cevi/conveniat-webpage/commit/48f1e44a3e36a667aaf9340ae5246e783d5e9408))
* **material:** material depot for reservations, loans and returns ([c767084](https://github.com/cevi/conveniat-webpage/commit/c7670844c8466ce6f1753afe67bfdaa8e27b0fff))
* **material:** phone-first lists, bulk actions and pagination ([45a1c8f](https://github.com/cevi/conveniat-webpage/commit/45a1c8fd415371e0af46bc135e1250b5e3dcd1de))


### Bug Fixes

* **admin:** push subscription page uses Payload's own edit view ([9a2271d](https://github.com/cevi/conveniat-webpage/commit/9a2271d250552718dbd26bf3dbc3f5be5de17d0c))
* **billing:** seed the Höfe right after the users ([1b89717](https://github.com/cevi/conveniat-webpage/commit/1b897175efcebc306b171e04f546421cad93669a))
* **documents:** downloads cell no longer crashes the edit view's form state ([6df4db1](https://github.com/cevi/conveniat-webpage/commit/6df4db1555bfc34294704e2172a762b740c5da29))
* **documents:** downloads cell no longer crashes the edit view's form state ([d9e2861](https://github.com/cevi/conveniat-webpage/commit/d9e2861ac6757f4155bb5e457161f276eda7c927))
* **forms:** helper job list returns only the fields the form shows ([5178b77](https://github.com/cevi/conveniat-webpage/commit/5178b77e790c8d9f53918d6d16c18c018a70d6ef))
* **forms:** helper job list returns only the fields the form shows ([ae36be5](https://github.com/cevi/conveniat-webpage/commit/ae36be5bd41db3f63afcaf90b82ade1114dfbb22))
* **material:** keep the depot tabs clear of the header logo on phones ([fd518aa](https://github.com/cevi/conveniat-webpage/commit/fd518aa29d314ecb423c573c8eb6209e57c475a3))
* **material:** review findings on requests, the role gate and touch targets ([0db5aca](https://github.com/cevi/conveniat-webpage/commit/0db5acaa53714fb617a5227e3c861120063c3ee1))
* **onboarding:** skip the Cevi.DB login screen while offline ([809e9bd](https://github.com/cevi/conveniat-webpage/commit/809e9bd29e9049decc07862fc2af97a6ea303c58))
* **payload-cms:** donation barometer test passes on ICU before 78 ([557b83d](https://github.com/cevi/conveniat-webpage/commit/557b83db4a9f2d14b1a4347cd1411cab46606490))
* **payload-cms:** donation barometer test passes on ICU before 78 ([00a2f9a](https://github.com/cevi/conveniat-webpage/commit/00a2f9a6bf30ddb8ed7bcdde0ac4e4e00be8d374))
* **presence:** auto checkout runs every queue tick instead of every 5 minutes ([2164906](https://github.com/cevi/conveniat-webpage/commit/21649063b30f7ff2ae38f32037560b353d140c34))
* **push:** only admins can read push history or send test pushes ([bc9fe0c](https://github.com/cevi/conveniat-webpage/commit/bc9fe0c3b3ee79204cf2af86edc38044f39c336e))
* **push:** only admins can read push history or send test pushes ([3e52743](https://github.com/cevi/conveniat-webpage/commit/3e52743e5367022ad8793d0dafc911a7d7ac5313))
* **push:** push history and test sends are for full admins only ([dd8da74](https://github.com/cevi/conveniat-webpage/commit/dd8da74079a4bc47de4360877c1b293b772f8e1c))
* **push:** record taps on native app notifications ([3a1093e](https://github.com/cevi/conveniat-webpage/commit/3a1093ec314fe0fa88e49cbb7a40f28ab957bfa2))


### Performance

* **docker:** cut the production image from 3.6 GB to 750 MB ([f5cbe88](https://github.com/cevi/conveniat-webpage/commit/f5cbe88a72cbd62bbc825fd5a9fff460974e0859))
* **docker:** cut the production image from 3.6 GB to 750 MB ([c04c16d](https://github.com/cevi/conveniat-webpage/commit/c04c16d56ffea0c85ec017925b8eaaeea46f7325))

## [1.16.0](https://github.com/cevi/conveniat-webpage/compare/v1.15.0...v1.16.0) (2026-09-26)


### Features

* **forms:** send a confirmation email only for the branch a person took ([10973e9](https://github.com/cevi/conveniat-webpage/commit/10973e91c2b0ba02c765ab5315b704e4c35710ca))
* **forms:** send a confirmation email only for the branch a person took ([3b33ae8](https://github.com/cevi/conveniat-webpage/commit/3b33ae846cbabed8e8a2763b2d93d8cff4daae12))
* **mcp:** publish and unpublish documents through a per-key capability ([90d3942](https://github.com/cevi/conveniat-webpage/commit/90d3942bd91914763c23a5daf3875f851a7ea22a))
* **mcp:** publish and unpublish documents through a per-key capability ([5c5be25](https://github.com/cevi/conveniat-webpage/commit/5c5be25c42e6d3c57becec1e87306b0f2496032a))
* **payload-cms:** open the frontend in app or web view from the dashboard ([56f5029](https://github.com/cevi/conveniat-webpage/commit/56f50292d79ed0c85aeb0530a70e2431e25eef6b))
* **payload-cms:** open the frontend in app or web view from the dashboard ([aa21934](https://github.com/cevi/conveniat-webpage/commit/aa21934e52e6ce3170cc31ea29d2c148c42af4af)), closes [#1633](https://github.com/cevi/conveniat-webpage/issues/1633)


### Bug Fixes

* **billing:** write the bill overview Excel in Banana's import format ([fe23c64](https://github.com/cevi/conveniat-webpage/commit/fe23c649885c38e59ecc3df03971dfa1c562be1c))
* **billing:** write the bill overview Excel in Banana's import format ([91c8350](https://github.com/cevi/conveniat-webpage/commit/91c8350c6165b9d3ad810871920e6e640b08c879))
* **logging:** route the last server-side console calls through the logger ([c023a8b](https://github.com/cevi/conveniat-webpage/commit/c023a8bb0b3ce3876484f0b657853663ac82ae8f))
* **logging:** route the last server-side console calls through the logger ([374dffb](https://github.com/cevi/conveniat-webpage/commit/374dffb354b8ec0186ad4e136f36211f9d43bde6)), closes [#1525](https://github.com/cevi/conveniat-webpage/issues/1525)
* **mcp:** publishing respects the key's per-collection update toggle ([d99726c](https://github.com/cevi/conveniat-webpage/commit/d99726c84a1aaa38173d54c98df5369592f69bd7))

## [1.15.0](https://github.com/cevi/conveniat-webpage/compare/v1.14.0...v1.15.0) (2026-09-26)


### Features

* **billing:** download the bill overview Excel from the bill settings ([5beaf15](https://github.com/cevi/conveniat-webpage/commit/5beaf151f002013d6b489f6434833b4325f5547f))
* **billing:** download the bill overview Excel from the bill settings ([d87d712](https://github.com/cevi/conveniat-webpage/commit/d87d712a43cdbc859782f2ca131d03cb310d9d71))
* **cms:** add posterHero full-bleed banner block ([be6bd1a](https://github.com/cevi/conveniat-webpage/commit/be6bd1a05871178b113f834123a2769b87c4124f))
* **cms:** add posterHero full-bleed banner block ([4803351](https://github.com/cevi/conveniat-webpage/commit/480335198e4d44011992358b337c49e6aad1dff6))
* **mcp:** serve helper jobs over MCP ([b50bad6](https://github.com/cevi/conveniat-webpage/commit/b50bad61efb5387d0ef89280bcfcea90bccc6461))


### Bug Fixes

* **billing:** keep the bill overview download out of the browser cache ([d54c5ac](https://github.com/cevi/conveniat-webpage/commit/d54c5acef73ec9f60da83214668182cfa8a2ea7c))
* **cms:** poster hero sits flush under the header ([dbd51be](https://github.com/cevi/conveniat-webpage/commit/dbd51be38d61eb6b4ad78268ae05ab4053974ac6))
* **push:** title notifications with the deployment's app name ([e9c0bee](https://github.com/cevi/conveniat-webpage/commit/e9c0bee037eee83c196a99094dcb062ddc908583))
* **push:** title notifications with the deployment's app name ([08428c1](https://github.com/cevi/conveniat-webpage/commit/08428c1931374fb476af905afe607279b757a04b)), closes [#1855](https://github.com/cevi/conveniat-webpage/issues/1855)

## [1.14.0](https://github.com/cevi/conveniat-webpage/compare/v1.13.0...v1.14.0) (2026-09-26)


### Features

* **documents:** count downloads and show them in the admin panel ([fff4bf8](https://github.com/cevi/conveniat-webpage/commit/fff4bf8dec2e0f0286a6316c0af19d50e5518e04))
* **documents:** count downloads and show them in the admin panel ([6b37f5f](https://github.com/cevi/conveniat-webpage/commit/6b37f5f73807f36292f7267d8451b9129a29755b))
* **menu:** keep desktop submenu open until an outside click ([4f16d2b](https://github.com/cevi/conveniat-webpage/commit/4f16d2b0954573814b8eca32ec9146bfd91defe3))
* **menu:** open desktop submenus on click instead of hover ([0b6ea51](https://github.com/cevi/conveniat-webpage/commit/0b6ea51669306dcea14678de2e39799883693d6b))
* **menu:** open desktop submenus on click, close on outside click ([52ff10b](https://github.com/cevi/conveniat-webpage/commit/52ff10b25f5125305cc17c6a8ccdb71c93116e30))


### Bug Fixes

* **billing:** export the accounting CSV in Banana's import format ([9d21360](https://github.com/cevi/conveniat-webpage/commit/9d2136039601d288cae4abe4200a090f0928365f))
* **billing:** export the accounting CSV in Banana's import format ([7342fd6](https://github.com/cevi/conveniat-webpage/commit/7342fd6b00b896328767c4827e1362a9531c122a))
* **documents:** keep downloads of users missing from the Postgres mirror ([6abe202](https://github.com/cevi/conveniat-webpage/commit/6abe202f24f0357ebb0ca5cc2473469056740766))
* **mcp:** pages saved over MCP clear the page cache ([27bb057](https://github.com/cevi/conveniat-webpage/commit/27bb057b43318c97c80e301243de85e55a78f1fe))
* **mcp:** pages saved over MCP clear the page cache ([ca923ba](https://github.com/cevi/conveniat-webpage/commit/ca923ba31a0cfa55148378171c6bc42f27b2a9f6))
* **mcp:** save every MCP write as a draft ([0d71948](https://github.com/cevi/conveniat-webpage/commit/0d71948ae7d4e7656b6ce5fad133cb28909bf771))
* **mcp:** save every MCP write as a draft ([e89ef39](https://github.com/cevi/conveniat-webpage/commit/e89ef394cf33da898e5c08cbbc08628319a6cf1f))
* **preview:** only editors can mint preview tokens ([2d1994a](https://github.com/cevi/conveniat-webpage/commit/2d1994a5d15309dc9423124fdd928e17a9437ad4))
* **preview:** only editors can mint preview tokens ([99f378a](https://github.com/cevi/conveniat-webpage/commit/99f378a7459f7facfea947566bd46d7fb2043a10))

## [1.13.0](https://github.com/cevi/conveniat-webpage/compare/v1.12.1...v1.13.0) (2026-09-24)


### Features

* **documents:** localized display name for downloads ([635454a](https://github.com/cevi/conveniat-webpage/commit/635454adb35152355a62dfcff16ac845678519c0))
* **documents:** localized display name for downloads ([eb32224](https://github.com/cevi/conveniat-webpage/commit/eb32224954c7c27bf2231e31cfca7ba79725284c)), closes [#250](https://github.com/cevi/conveniat-webpage/issues/250) [#219](https://github.com/cevi/conveniat-webpage/issues/219)
* **documents:** name saved files after the display name ([21621b9](https://github.com/cevi/conveniat-webpage/commit/21621b9e1770b9c5e664122d8f72b52c98c89ef9))


### Bug Fixes

* **deploy:** serve con27.ch association files without the /go prefix ([7950bbc](https://github.com/cevi/conveniat-webpage/commit/7950bbcba3c5f2ed143a98a80f7f14ae44d5052c))
* **deploy:** serve con27.ch association files without the /go prefix ([7adbbc5](https://github.com/cevi/conveniat-webpage/commit/7adbbc5ddd570dfdf3c7b32ec8cba5b7caaf0991)), closes [#1847](https://github.com/cevi/conveniat-webpage/issues/1847)

## [1.12.1](https://github.com/cevi/conveniat-webpage/compare/v1.12.0...v1.12.1) (2026-09-23)


### Bug Fixes

* add Conveniat27 native app to universal/app link verification files ([3763382](https://github.com/cevi/conveniat-webpage/commit/376338210a8a4455a53e3183bef861d57d230934))
* add Conveniat27 native app to universal/app link verification files ([2cc3b38](https://github.com/cevi/conveniat-webpage/commit/2cc3b38a06e46a5952ae272f4db0dd3d16926279)), closes [#1843](https://github.com/cevi/conveniat-webpage/issues/1843)

## [1.12.0](https://github.com/cevi/conveniat-webpage/compare/v1.11.3...v1.12.0) (2026-09-22)


### Features

* **observability:** attach the trace id to reported errors ([e2e5a1f](https://github.com/cevi/conveniat-webpage/commit/e2e5a1fe373ecc507967ff07f4f947f88a830182))
* **trpc:** trace every procedure and record its duration ([375e52d](https://github.com/cevi/conveniat-webpage/commit/375e52d5a2b95e40b8730eaff22557f9393c4413))
* **jobs:** trace every task run and record its duration ([4a75f18](https://github.com/cevi/conveniat-webpage/commit/4a75f18ba2c5087becafd538d4c675f4b8791d36))


### Bug Fixes

* **push:** detect the Conveniat27 native app user agent ([b714d88](https://github.com/cevi/conveniat-webpage/commit/b714d88abe12f873571743008abb10af0c12fcb3)), closes [#1838](https://github.com/cevi/conveniat-webpage/issues/1838)
* **billing:** refresh the name of a Hof renamed in Cevi.DB ([d865adc](https://github.com/cevi/conveniat-webpage/commit/d865adc1696c29df4d39d1df37d87cc8302bb010))
* **billing:** show the stored Hof names as text, not as entities ([655a5ec](https://github.com/cevi/conveniat-webpage/commit/655a5ec0da609e977c4ec0ee2612b2dafa23f0d3))
* **billing:** make the subevent walk readable in Loki ([01b2843](https://github.com/cevi/conveniat-webpage/commit/01b28431e081949f49a31e9026b3e64ddd8e9dac))
* **auth:** scanner probes are logged as debug instead of errors ([ec4ff44](https://github.com/cevi/conveniat-webpage/commit/ec4ff44eff1781978395b35e74d29bbfd63287ee))
* **observability:** job runner no longer logs under a dead request span ([c645ca7](https://github.com/cevi/conveniat-webpage/commit/c645ca7be7b9c82e9d9b40ef2a05aee17d26693b))
* **observability:** pass the startup error as a log attribute ([d33f695](https://github.com/cevi/conveniat-webpage/commit/d33f69565d2b7eeb57435d8691fa694438a410dd))

## [1.11.3](https://github.com/cevi/conveniat-webpage/compare/v1.11.2...v1.11.3) (2026-09-21)


### Bug Fixes

* correct Android FCM channel id to conveniat27-push ([f038a96](https://github.com/cevi/conveniat-webpage/commit/f038a96dec29d9e02a2d65cea2b0880f76f14b3b))
* correct Android FCM channel id to conveniat27-push ([817d7ff](https://github.com/cevi/conveniat-webpage/commit/817d7ffd5e76faf783147ff257de648c29bd8546))

## [1.11.2](https://github.com/cevi/conveniat-webpage/compare/v1.11.1...v1.11.2) (2026-09-20)


### Bug Fixes

* **go:** resolve a short link to the page's canonical address ([28e235d](https://github.com/cevi/conveniat-webpage/commit/28e235df9618c513246fe557ab58c70c25e31f18))
* **go:** resolve a short link to the page's canonical address ([56c36b0](https://github.com/cevi/conveniat-webpage/commit/56c36b0302f410b558e7c0886d2879f6217ef745))

## [1.11.1](https://github.com/cevi/conveniat-webpage/compare/v1.11.0...v1.11.1) (2026-09-20)


### Bug Fixes

* **go:** send short links off the host they arrived on ([7b168c0](https://github.com/cevi/conveniat-webpage/commit/7b168c01901739c2b7ccd575bb06f642d0b1e24d))
* **go:** send short links off the host they arrived on ([7351612](https://github.com/cevi/conveniat-webpage/commit/7351612ce12a27134b008d6c2def4389586b292c))

## [1.11.0](https://github.com/cevi/conveniat-webpage/compare/v1.10.0...v1.11.0) (2026-09-20)


### Features

* **billing:** download the weekly report on demand ([bddc516](https://github.com/cevi/conveniat-webpage/commit/bddc516a1d4828e759150d1f30e24f63ee638cfa))
* **billing:** download the weekly report on demand ([66ebbc2](https://github.com/cevi/conveniat-webpage/commit/66ebbc228b97befbb6ecc7c24a67785db0a43ee6))


### Bug Fixes

* **admin:** lend an add-on column a login when none is free ([ce34bf4](https://github.com/cevi/conveniat-webpage/commit/ce34bf4d79c73efee0b25857e8a9343efe7dfbde))
* **admin:** show what an add-on group grants in the access overview ([c526689](https://github.com/cevi/conveniat-webpage/commit/c52668970730d7e52d3bab454f0478f10276828e))
* **admin:** show what an add-on group grants in the access overview ([dfc12ab](https://github.com/cevi/conveniat-webpage/commit/dfc12abd6848b56f5bb9f5acd007be960df8c45a))
* **billing:** decode HTML entities in Hof names from Cevi.DB ([d0f61b7](https://github.com/cevi/conveniat-webpage/commit/d0f61b7dd5f022c6d095978925699565aef9ed1c))
* **billing:** decode HTML entities in Hof names from Cevi.DB ([97890cd](https://github.com/cevi/conveniat-webpage/commit/97890cdf1c710115ead21f68611451497756c3b6))
* **billing:** let an expired session through the restricted-person fallback ([68678ad](https://github.com/cevi/conveniat-webpage/commit/68678ad48e50c7d3e35e263f91356115834c3ab9))
* **billing:** report an expired Cevi.DB session instead of a missing question ([08791f9](https://github.com/cevi/conveniat-webpage/commit/08791f92a06560dbba8bf55749e0d25b8181b462))
* **billing:** report an expired Cevi.DB session instead of a missing question ([5a5ecb9](https://github.com/cevi/conveniat-webpage/commit/5a5ecb9dd5c35601d1381dcbb7a225a17db499ec))
* **billing:** stop the sync when the Cevi.DB session is gone ([6aa381a](https://github.com/cevi/conveniat-webpage/commit/6aa381ae65e67673635bc9cb9d05d878fd531244))
* **forms:** drop Finanzen and Relations from the Ressort wish ([41ee0c0](https://github.com/cevi/conveniat-webpage/commit/41ee0c0e5d55de167556248c69bc8cca4f50fe16))
* **forms:** drop Finanzen and Relations from the Ressort wish ([950688b](https://github.com/cevi/conveniat-webpage/commit/950688bdb94dee0d6a908aa98281a43198831412))
* **go:** answer a short link with an HTTP redirect ([a306c5c](https://github.com/cevi/conveniat-webpage/commit/a306c5c218a76865367da46a6ee22885e32c87da))
* **go:** answer a short link with an HTTP redirect ([163bce9](https://github.com/cevi/conveniat-webpage/commit/163bce9fc5f79a01a8ad4bd56b73f82dfd6123e7))
* **payload:** declare access on every collection and global ([1dbecc8](https://github.com/cevi/conveniat-webpage/commit/1dbecc8b8d14b9036824835ab12fc3bc12901156))
* **payload:** declare access on every collection and global ([bf763c6](https://github.com/cevi/conveniat-webpage/commit/bf763c6c8cd522be5d8669d3fb1a687b84a441a0))


### Performance

* **mail:** delete DMARC aggregate reports from the bounce mailbox ([36847e9](https://github.com/cevi/conveniat-webpage/commit/36847e9be89156d64cdb5cc38dbd2013d9c4d55e))
* **mail:** delete DMARC aggregate reports from the bounce mailbox ([0f941a2](https://github.com/cevi/conveniat-webpage/commit/0f941a2ce9a8cb682ace210df4b3e992aa114ca9))

## [1.10.0](https://github.com/cevi/conveniat-webpage/compare/v1.9.3...v1.10.0) (2026-09-20)


### Features

* **admin:** group the admin panel by website, app and back office ([fd0d4da](https://github.com/cevi/conveniat-webpage/commit/fd0d4dab1e771f5c2d31163aecb694f74daba23d))


### Bug Fixes

* **admin:** hide emergency cards and photo contests from editors without write access ([e8ec990](https://github.com/cevi/conveniat-webpage/commit/e8ec9903cfc2931d130a68c09a5a74f0f15cfce7))
* **admin:** only admins and the web core team see the cache actions ([660e0bd](https://github.com/cevi/conveniat-webpage/commit/660e0bdcf8560f26bf95e9ce863f8a7eb3d598b1))

## [1.9.3](https://github.com/cevi/conveniat-webpage/compare/v1.9.2...v1.9.3) (2026-09-20)


### Bug Fixes

* **jobs:** keep a worker's claim readable across a rolling deploy ([d38e3ba](https://github.com/cevi/conveniat-webpage/commit/d38e3baab695d9b6475a0c769146e45868a28a6f))
* **jobs:** let a task record its own log entry ([b3558ed](https://github.com/cevi/conveniat-webpage/commit/b3558edaffcaa6f07c8b8b01e9c08edc2c2d4495))
* **jobs:** let a task record its own log entry ([fa5c74f](https://github.com/cevi/conveniat-webpage/commit/fa5c74feeca4ec08a7bb423d6a1d01c7e906a2d0))
* **jobs:** publish every job a worker is running, as it starts ([d0e32c9](https://github.com/cevi/conveniat-webpage/commit/d0e32c926c4bdb3f2b4bc358b53b3c9842aa337b))
* **logging:** route per-request server logs through the logger ([c6b286d](https://github.com/cevi/conveniat-webpage/commit/c6b286d348e8a588ce52e566b98693b4a7ff195d))
* **mail:** read past mail the bounce check cannot place ([fac85ea](https://github.com/cevi/conveniat-webpage/commit/fac85ea019434c0d6bb2a490a8e18e6b7d98f151))
* **mail:** read past mail the bounce check cannot place ([25e18b8](https://github.com/cevi/conveniat-webpage/commit/25e18b85e6d2493345154c500f396d9bb4f3a8b1))
* **mail:** tell a missing record apart from a failed lookup ([a6196ad](https://github.com/cevi/conveniat-webpage/commit/a6196ad844c57befaba404b681b4e7fd6aff199d))
* **payload-cms:** strip control characters from saved content ([d71d110](https://github.com/cevi/conveniat-webpage/commit/d71d1108587eb4336cc45a0dd5492a2afa2d3f79))
* **payload-cms:** strip control characters on plugin collections too ([f2faf9f](https://github.com/cevi/conveniat-webpage/commit/f2faf9f1eef9a9f03f75be5ed4738a8f79e2cd59))


### Performance

* **jobs:** make a worker heartbeat a single write ([c3d8ac5](https://github.com/cevi/conveniat-webpage/commit/c3d8ac592c408720d9c1cf5dadf976d1aa9d4e0f))

## [1.9.2](https://github.com/cevi/conveniat-webpage/compare/v1.9.1...v1.9.2) (2026-09-20)


### Bug Fixes

* **billing:** fold repeated entries in a participant's sync history ([5aeffea](https://github.com/cevi/conveniat-webpage/commit/5aeffea2a53b94fae256e1713a2d02dea0c2d090))
* **billing:** fold repeated entries in a participant's sync history ([44f2740](https://github.com/cevi/conveniat-webpage/commit/44f2740bb3be3df669009d63f13895e28e047858))
* **billing:** keep a Cevi.DB write-back value out of a folded run ([f37fb40](https://github.com/cevi/conveniat-webpage/commit/f37fb40dff7c7eabbd6bb429e50d83d0c95d5a12))
* **billing:** keep the scheme test off bare hosts starting with http ([c14799d](https://github.com/cevi/conveniat-webpage/commit/c14799d50908d90de08bc5f023667e1c9678b217))
* **billing:** print web addresses in the bill letter as links ([f324cf2](https://github.com/cevi/conveniat-webpage/commit/f324cf2df21dc2e5c9181a152a2fd2522580bdec))
* **billing:** print web addresses in the bill letter as links ([76b3b08](https://github.com/cevi/conveniat-webpage/commit/76b3b0831cabba4523290f5cdc6192c717f4a6ce))
* **ci:** push an image Shepherd can actually redeploy ([1905bbd](https://github.com/cevi/conveniat-webpage/commit/1905bbdcd14e8fe07b52e505c0bed3973f0b9cde))
* **ci:** push an image Shepherd can actually redeploy ([3c32db9](https://github.com/cevi/conveniat-webpage/commit/3c32db9e5959040ff901768a8bcf31c9948e40a6))
* **jobs:** let a job record the task it just finished ([14eb853](https://github.com/cevi/conveniat-webpage/commit/14eb8535764e0ecad782c299600f95ea3ac816e0))
* **jobs:** let a job record the task it just finished ([c9c27ed](https://github.com/cevi/conveniat-webpage/commit/c9c27ed5cf28878bd8f3d5468c369731a3b1e82e))
* **jobs:** run scheduled tasks on their cron, not on every queue poll ([169f11d](https://github.com/cevi/conveniat-webpage/commit/169f11da078fd3538afa20c22251b7805c1c1af9))
* **jobs:** run scheduled tasks on their cron, not on every queue poll ([3145a50](https://github.com/cevi/conveniat-webpage/commit/3145a503ee32b0a91f4f7bbf0f8336db29c51085))
* **jobs:** say so when Payload moves the task log error field ([3cdf42b](https://github.com/cevi/conveniat-webpage/commit/3cdf42b44923cec5cda41c76ff917a1fc9631121))
* **jobs:** weekly report keeps its slot, nightly sync is queued once ([3a5012b](https://github.com/cevi/conveniat-webpage/commit/3a5012bad4bc93b43d9d72a2452c6f3a043f5cba))

## [1.9.1](https://github.com/cevi/conveniat-webpage/compare/v1.9.0...v1.9.1) (2026-09-19)


### Dependencies

* **deps:** bump Payload CMS to 3.90.1 and refresh dependencies ([12ad7d8](https://github.com/cevi/conveniat-webpage/commit/12ad7d80613ac858181bd5210137e73d5846d7f6))
* **deps:** bump Payload CMS to 3.90.1 and refresh dependencies ([7bc5e42](https://github.com/cevi/conveniat-webpage/commit/7bc5e42006cbe419ed613f62810ee0f5339661b6))

## [1.9.0](https://github.com/cevi/conveniat-webpage/compare/v1.8.1...v1.9.0) (2026-09-15)


### Features

* **billing:** remind a Hof's Adressverwalter about missing Pflichtangaben ([4f79fa0](https://github.com/cevi/conveniat-webpage/commit/4f79fa0e7139f5de7c7cf4915ddf2922db163b1b))
* **billing:** remind a Hof's Adressverwalter about missing Pflichtangaben ([3f755da](https://github.com/cevi/conveniat-webpage/commit/3f755da0f47fb9e299703adb7aa9f9cbfa98f33c))
* **billing:** separate general registration report and finance mail ([49a041d](https://github.com/cevi/conveniat-webpage/commit/49a041d10f49978094a11d419263220d60888da7))
* **billing:** separate general registration report and finance mail ([b8341ec](https://github.com/cevi/conveniat-webpage/commit/b8341ece87aedc09da7174b47707d3a9287249de))
* **billing:** set the Anmeldestatus to "Rechnung gestellt" in the Cevi.DB ([f0598dc](https://github.com/cevi/conveniat-webpage/commit/f0598dca5b4e8ce64ad47e9ea5d8e21079596692))
* **billing:** sync participants from the Cevi.DB every night ([99e668c](https://github.com/cevi/conveniat-webpage/commit/99e668cd8d9321f702ce5b3e84f0844497676883))
* **forms:** helpers can mark a second availability slot ([b965eb7](https://github.com/cevi/conveniat-webpage/commit/b965eb77f6af029c75257aa8e5b44610d00e03f7))


### Bug Fixes

* **billing:** address greptile feedback on lock failure and scheduler count handling ([a043b7b](https://github.com/cevi/conveniat-webpage/commit/a043b7b26bea143921edb9ce09d87fc9d0a47b75))
* **billing:** make weekly report reason and error messages english ([3114a17](https://github.com/cevi/conveniat-webpage/commit/3114a1774d8b87cfaa7fb131d055ddeaf37595ad))
* **billing:** prevent duplicate weekly report emails with distributed locking ([2ee9132](https://github.com/cevi/conveniat-webpage/commit/2ee913262af1cd94366805c77f70f661104f10b5))
* **billing:** prevent duplicate weekly report emails with redis distributed locking ([03573bb](https://github.com/cevi/conveniat-webpage/commit/03573bb9e29686e19b4460baacdef737f01e33a5))
* **billing:** reminder run sends each Hof at most once a week ([3695cb2](https://github.com/cevi/conveniat-webpage/commit/3695cb23f31ed6dce802fac54e9d06209646753f))
* **billing:** use english reason and error messages for weekly report ([55e56be](https://github.com/cevi/conveniat-webpage/commit/55e56be32e1fecf3b338004148f33da6a0e8bc53))

## [1.8.1](https://github.com/cevi/conveniat-webpage/compare/v1.8.0...v1.8.1) (2026-09-14)


### Dependencies

* **deps:** bump the npm_and_yarn group across 1 directory with 3 updates ([b9f34c3](https://github.com/cevi/conveniat-webpage/commit/b9f34c3b6efb12e0bfb97e4454a387cd3ae7a2d1))
* **deps:** bump the npm_and_yarn group across 1 directory with 3 updates ([4c2e235](https://github.com/cevi/conveniat-webpage/commit/4c2e235233b8181aab31b6819bccedffcbd3e81c))

## [1.8.0](https://github.com/cevi/conveniat-webpage/compare/v1.7.6...v1.8.0) (2026-09-14)


### Features

* **forms:** let helpers enrol for a multi-day slot instead of a role ([70bd229](https://github.com/cevi/conveniat-webpage/commit/70bd2299a400bdf6bbea552ee0a972ea5f6d3346))
* **forms:** let helpers enrol for a multi-day slot instead of a role ([1fb7645](https://github.com/cevi/conveniat-webpage/commit/1fb764552691ac3f42bd2b97bceccefa2375e46e))
* **forms:** pick a helper's availability on a calendar instead of fixed slots ([e3fe775](https://github.com/cevi/conveniat-webpage/commit/e3fe775600851629bf4f9389f159ebac981f757c))


### Bug Fixes

* **billing:** ignore Aufbau- and Abbaulager events in sync and subevents ([69259b4](https://github.com/cevi/conveniat-webpage/commit/69259b4da8d6ff4d2c405f907743f56d7c69ff06))
* **billing:** ignore Aufbau- and Abbaulager events in sync and subevents ([2eb560a](https://github.com/cevi/conveniat-webpage/commit/2eb560a19128ec72e9968bcf07efa2a780992e93))
* **billing:** reconcile participants for excluded events and handle non-string event names safely ([2f1ec8e](https://github.com/cevi/conveniat-webpage/commit/2f1ec8ed06421eeec99f91108852ca270f7c1543))
* **forms:** calendar names range endpoints and caps the date window ([132d8d0](https://github.com/cevi/conveniat-webpage/commit/132d8d00f25db76435a4ff53f803de0dd3a0b7f0))
* **forms:** drop the answers of a branch the helper left ([57482a9](https://github.com/cevi/conveniat-webpage/commit/57482a968966eac5f0cd0f60e06c1820ee54fe47))
* **offline:** darken offline-page text so it is readable on the light background ([bad6c1f](https://github.com/cevi/conveniat-webpage/commit/bad6c1fcbcc67c91ffbc5973453c8b1eaae7df9a))
* **offline:** darken offline-page text so it is readable on the light background ([3d2954b](https://github.com/cevi/conveniat-webpage/commit/3d2954bef5eddd96f3e626bf10a876f6face5d9a))
* **tracing:** keep Node-only instrumentation out of the Edge bundle ([4ecf17a](https://github.com/cevi/conveniat-webpage/commit/4ecf17ab110290b1179b4664cd7546737e130c85))
* **tracing:** keep Node-only instrumentation out of the Edge bundle ([699b711](https://github.com/cevi/conveniat-webpage/commit/699b711a45f195854db2b1afba402b19eabb6ff8))

## [1.7.6](https://github.com/cevi/conveniat-webpage/compare/v1.7.5...v1.7.6) (2026-09-12)


### Bug Fixes

* **map:** adapt to the ESM-only maplibre-gl 6 ([211e3ec](https://github.com/cevi/conveniat-webpage/commit/211e3ece56ca607a21f45664fb21a2cb64e0246b))
* **map:** adapt to the ESM-only maplibre-gl 6 ([1658623](https://github.com/cevi/conveniat-webpage/commit/1658623062d0c819293a8c7f9c5806e993c44d0e))


### Dependencies

* **deps:** bump maplibre-gl ([4a48687](https://github.com/cevi/conveniat-webpage/commit/4a48687d74ee37d49eafb2727537f99b4e263fbb))
* **deps:** bump maplibre-gl from 5.24.0 to 6.4.1 in the npm_and_yarn group across 1 directory ([00e334a](https://github.com/cevi/conveniat-webpage/commit/00e334a373c4f8bb37283b3bcb49652675da5c73))

## [1.7.5](https://github.com/cevi/conveniat-webpage/compare/v1.7.4...v1.7.5) (2026-09-12)


### Bug Fixes

* **billing:** only one worker runs a queued participant sync ([0803dda](https://github.com/cevi/conveniat-webpage/commit/0803ddadbbb0385161b924c00da7b1574325f398))
* **billing:** only one worker runs a queued participant sync ([6a6b79a](https://github.com/cevi/conveniat-webpage/commit/6a6b79a9224a2855fccb9d99dc2d08a955fe36fd))
* **billing:** only the worker holding the run lock clears the progress record ([dcca7e4](https://github.com/cevi/conveniat-webpage/commit/dcca7e432f5052e77ae32415f829be765c307c70))
* **billing:** only the worker holding the run lock clears the progress record ([6a1aae9](https://github.com/cevi/conveniat-webpage/commit/6a1aae9804b2b4e5296273b6ceef9d6122e75288))
* **compose:** pull the MinIO image from quay.io ([b2ecf8b](https://github.com/cevi/conveniat-webpage/commit/b2ecf8b8b8f8209afd8f39d2beafd6f7fac4367e))
* **compose:** pull the MinIO image from quay.io ([1f63b47](https://github.com/cevi/conveniat-webpage/commit/1f63b471b07ff480c2b410c2ef20c8ce644c90fa))
* **storage:** presigned uploads no longer carry an empty-body checksum ([1b6fe61](https://github.com/cevi/conveniat-webpage/commit/1b6fe61f98d6ce3ba2ad872f8f3bfad3e8598caf))
* **storage:** presigned uploads no longer carry an empty-body checksum ([6f05ac5](https://github.com/cevi/conveniat-webpage/commit/6f05ac573105ad21afe2519c4d3259bd1ac0ff3c))
* **tracing:** host and process memory metrics now reach Prometheus ([406fe8b](https://github.com/cevi/conveniat-webpage/commit/406fe8b480b73b27e855832d7835d34f25bf327e))
* **tracing:** host and process memory metrics now reach Prometheus ([09a405f](https://github.com/cevi/conveniat-webpage/commit/09a405fdcc20a1ecc49036ba77ec434b7b9040fd))

## [1.7.4](https://github.com/cevi/conveniat-webpage/compare/v1.7.3...v1.7.4) (2026-09-06)


### Bug Fixes

* **analytics:** drop browser extension exceptions from PostHog ([bae50b4](https://github.com/cevi/conveniat-webpage/commit/bae50b4702f40d084e0490abd45bf479eaa75cc0))
* **analytics:** drop browser extension exceptions from PostHog ([#1708](https://github.com/cevi/conveniat-webpage/issues/1708)) ([76a8f14](https://github.com/cevi/conveniat-webpage/commit/76a8f14b1d8eae8a2e172fb820d487c1e9ce0135))
* **analytics:** drop the masked cross-origin "Script error." from PostHog ([52f174c](https://github.com/cevi/conveniat-webpage/commit/52f174c57a3266e8cbddab3a1e5e4bfacaf13190)), closes [#1553](https://github.com/cevi/conveniat-webpage/issues/1553)
* **analytics:** drop the masked cross-origin "Script error." from PostHog ([#1711](https://github.com/cevi/conveniat-webpage/issues/1711)) ([0026ba1](https://github.com/cevi/conveniat-webpage/commit/0026ba14a4dfee94c98ebf1019cfb99a70fccf31))
* **analytics:** match the masked cross-origin error exactly ([833d12a](https://github.com/cevi/conveniat-webpage/commit/833d12aaa09985af63620492ef06ffccb1a6955c))
* **chunks:** recover from a stale bundle when an error boundary catches it ([b6d50e2](https://github.com/cevi/conveniat-webpage/commit/b6d50e284ff1996725a941fe5f8126deaf0e268b)), closes [#1625](https://github.com/cevi/conveniat-webpage/issues/1625) [#1587](https://github.com/cevi/conveniat-webpage/issues/1587) [#1588](https://github.com/cevi/conveniat-webpage/issues/1588)
* **chunks:** recover from a stale bundle when an error boundary catches it ([#1717](https://github.com/cevi/conveniat-webpage/issues/1717)) ([de183c5](https://github.com/cevi/conveniat-webpage/commit/de183c507e6f390201785437db81e67eb73ccc77))
* **docker:** keep previous builds' static assets reachable across a deploy ([5069b47](https://github.com/cevi/conveniat-webpage/commit/5069b470d202a83c971255d2dca7e3bb2a078e26))
* **docker:** keep previous builds' static assets reachable across a deploy ([#1721](https://github.com/cevi/conveniat-webpage/issues/1721)) ([08349d0](https://github.com/cevi/conveniat-webpage/commit/08349d094cd9da043e69c8c0cc4f1b74b165656b))
* **offline:** a closing IndexedDB connection is a cache miss, not a crash ([76f1dd0](https://github.com/cevi/conveniat-webpage/commit/76f1dd0cbb381c62d3762260181d6ab836ec2644)), closes [#1656](https://github.com/cevi/conveniat-webpage/issues/1656)
* **offline:** a closing IndexedDB connection is a cache miss, not a crash ([#1718](https://github.com/cevi/conveniat-webpage/issues/1718)) ([859e0e4](https://github.com/cevi/conveniat-webpage/commit/859e0e4f8914282b48b570577094cbd740607ce7))
* **posthog:** drop browser-worded fetch aborts and the cookies.set extension error ([e342ebc](https://github.com/cevi/conveniat-webpage/commit/e342ebc31846c67a5244d6a29026869ab64e13ca))
* **posthog:** drop browser-worded fetch aborts and the cookies.set extension error ([#1720](https://github.com/cevi/conveniat-webpage/issues/1720)) ([49a2c15](https://github.com/cevi/conveniat-webpage/commit/49a2c15c1a6f63ea31d0f17013a1bea59f2df4e8))
* **posthog:** match WebKit's "Internal error" only in its synthetic, stackless shape ([e4f94f0](https://github.com/cevi/conveniat-webpage/commit/e4f94f0b04998d695d90d57521fa947ec1e9f399))
* **proxy:** answer stray multipart form posts to pages with 400 ([c357b97](https://github.com/cevi/conveniat-webpage/commit/c357b9796882c37ae4dc24323de87665243aeac4)), closes [#1559](https://github.com/cevi/conveniat-webpage/issues/1559)
* **proxy:** answer stray multipart form posts to pages with 400 ([#1712](https://github.com/cevi/conveniat-webpage/issues/1712)) ([59b148a](https://github.com/cevi/conveniat-webpage/commit/59b148a6a54cb7cfde93e41048253b3e52671814))
* **pwa:** handle a service worker that cannot be registered ([57ab9c9](https://github.com/cevi/conveniat-webpage/commit/57ab9c9372dfc6cf70e619280c6df309d4b0abbd)), closes [#1668](https://github.com/cevi/conveniat-webpage/issues/1668)
* **pwa:** handle a service worker that cannot be registered ([#1710](https://github.com/cevi/conveniat-webpage/issues/1710)) ([9408518](https://github.com/cevi/conveniat-webpage/commit/94085185ba31f5dc24091ff0ca3e8d3a5d17cb8c))
* **telemetry:** drop exceptions whose whole stack is native code ([888f322](https://github.com/cevi/conveniat-webpage/commit/888f3228f6d6e8cda1db37b3f31fd90b46d72d82)), closes [#1667](https://github.com/cevi/conveniat-webpage/issues/1667)
* **telemetry:** drop exceptions whose whole stack is native code ([#1713](https://github.com/cevi/conveniat-webpage/issues/1713)) ([e939ff1](https://github.com/cevi/conveniat-webpage/commit/e939ff1839548f0a6acde6807079b5594a768a65))
* **telemetry:** name server errors that arrive without a message ([72fa25e](https://github.com/cevi/conveniat-webpage/commit/72fa25edb365ff56882957692e37fa670655139e)), closes [#1582](https://github.com/cevi/conveniat-webpage/issues/1582)
* **telemetry:** name server errors that arrive without a message ([#1715](https://github.com/cevi/conveniat-webpage/issues/1715)) ([9079e36](https://github.com/cevi/conveniat-webpage/commit/9079e3689a4ba22e77ffcb0299a125d3fe8e8f91))
* **telemetry:** stop iOS browser-injected scripts filing errors against us ([73c0387](https://github.com/cevi/conveniat-webpage/commit/73c03876cc0ef09c6f654b32da01fdc0dd385bbb)), closes [#1666](https://github.com/cevi/conveniat-webpage/issues/1666)
* **telemetry:** stop iOS browser-injected scripts filing errors against us ([#1709](https://github.com/cevi/conveniat-webpage/issues/1709)) ([e07f464](https://github.com/cevi/conveniat-webpage/commit/e07f464624a09824dab0cd95bc610617dafab5c2))


### Dependencies

* **deps-dev:** bump @faker-js/faker ([e3f2d1d](https://github.com/cevi/conveniat-webpage/commit/e3f2d1d59115877786f59fed5ff6a97d725cbc1c))
* **deps-dev:** bump @faker-js/faker from 9.9.0 to 10.5.0 in the npm_and_yarn group across 1 directory ([#1705](https://github.com/cevi/conveniat-webpage/issues/1705)) ([af2f23a](https://github.com/cevi/conveniat-webpage/commit/af2f23a1a0adf3691ad62c0c7564ec44b7cb1dd7))
* **deps:** bump the npm_and_yarn group across 1 directory with 2 updates ([c3e2b3a](https://github.com/cevi/conveniat-webpage/commit/c3e2b3a9b2b4befa9c2fd49bedce6fe2a732ef8a))
* **deps:** bump the npm_and_yarn group across 1 directory with 2 updates ([#1723](https://github.com/cevi/conveniat-webpage/issues/1723)) ([557c37a](https://github.com/cevi/conveniat-webpage/commit/557c37a07b2edb51dac57de06c47eb6e49fd0b6a))
