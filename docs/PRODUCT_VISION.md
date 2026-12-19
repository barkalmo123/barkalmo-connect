# Barkalmo Connect — Product Vision

**Tagline:** One Account. One World. Connected.

## Mission
Build a privacy-conscious, accessible social platform combining an original native social network with a unified workspace for managing supported third-party social accounts.

## Product principles
1. **Native-first:** The platform must be useful independently before external integrations are available.
2. **One identity:** Integrate Barkalmo Central Account through a verified, documented authentication interface.
3. **Official integrations only:** Use documented APIs, OAuth, required permissions, and provider review. Never scrape, impersonate users, bypass access controls, or collect third-party passwords.
4. **Honest capabilities:** Clearly label supported, read-only, limited, pending approval, and unavailable actions.
5. **No unapproved spending:** No paid APIs, subscriptions, credits, hosting commitments, or card requirements without explicit approval.
6. **Privacy and control:** Minimize data, protect tokens, provide disconnect, export, and deletion controls.
7. **Accessible everywhere:** Responsive support for web, Android, iOS, Linux, and macOS.
8. **Release control:** No production deployment or Render service creation until explicitly approved.

## Native social network
- Profiles, follows, blocks, privacy settings, and account preferences.
- Home feed with posts, comments, reactions, reposts, and saved items.
- Direct and group messaging with reporting and blocking.
- Groups, communities, topics, and moderation tools.
- Photo, video, and document sharing with upload safety checks.
- Short-form video and creator publishing tools.
- Search, discovery, hashtags, and user-controlled recommendations.
- Creator and business pages; social-commerce features staged behind security reviews.
- Notifications, data export, and account deletion.

## Unified social workspace
- Connect third-party accounts through provider-approved authorization.
- Display granted permissions and actual provider-specific capabilities.
- Prepare and schedule content only where official APIs permit.
- Cross-post only to destinations explicitly selected and authorized by the user.
- Unified inbox and analytics only where official APIs expose the required data.
- Never promise account control beyond documented API capabilities.

## Platforms
Web, Android, iOS, Linux desktop, and macOS desktop.

## Delivery sequence
1. Repository conventions, architecture, security baseline, and CI checks.
2. Responsive native experience, account/profile/feed flows.
3. Messaging, communities, media, moderation, and notifications.
4. Provider adapters, one at a time, after verifying API access and approval requirements.
5. Testing, documentation, and explicit release approval before production deployment.
