# TEO AI OS — Architecture and Delivery Plan

## Product definition

TEO AI OS is a child-focused smartphone experience with conventional touch navigation and a voice-first AI assistant. It is intended to become a system-level mobile environment, not remain only a standalone app. The first implementation will be prototyped safely on top of Android; the long-term system build will use AOSP where device support permits.

The companion product is **TEO Parent**, a separate parent-facing app connected to the child's device through an authenticated family account.

## Product components

### 1. TEO AI OS (child device)
- Home screen, app drawer, quick settings and child-friendly navigation.
- TEO AI assistant with voice and touch interaction.
- Approved apps and contacts.
- Morning/evening routines and child activities.
- Daily free-time allowance and scheduled night lock.
- Emergency calling and essential safety functions remain available.

### 2. TEO Routine and Time Control
- Parent-configured daily routines.
- Parent-confirmed routine completion.
- Free-time rules and app/category allowlists.
- Configurable bedtime and morning wake time, with weekday/weekend schedules.
- A warning before bedtime and a clear child-facing countdown.
- Schedule enforcement must survive app restarts and device reboots.

### 3. TEO Parent
- Pairing and management of a child's device.
- Configure bedtime, wake time, free-time limits and allowed apps.
- Create and edit routine tasks.
- View routine completion and device policy status.
- Grant a time-limited exception with parent authentication.
- Receive alerts for important device and policy events.

### 4. TEO Family Connection
- Authenticated device pairing and family membership.
- Encrypted transport and least-privilege authorization.
- Signed policy updates, versioning and audit events.
- Offline-safe behavior: the child's device keeps enforcing the last valid policy if connectivity is lost.
- No remote microphone/camera access or covert monitoring.

## Night mode behavior

At the configured bedtime, the child device enters **Night Mode** until the configured wake time:
- Entertainment and other non-essential apps are blocked by the system policy.
- The display may turn off and the device may enter Android's supported low-power state.
- Emergency calling, approved parent contacts, alarms and essential system services remain available.
- The schedule is evaluated using local device time and is restored after reboot.
- A parent may grant a time-limited exception; the child cannot change the schedule.

**Important implementation boundary:** a normal Android app cannot reliably hibernate or lock the entire phone, nor prevent a child from switching apps or changing system settings. A trustworthy system-wide implementation requires a managed/dedicated-device configuration and/or a custom AOSP system build with privileged policy enforcement. The current Expo app can only demonstrate an app-level prototype; it must not be presented as full-device enforcement.

## Security and child safety requirements
- Parent actions require strong authentication; a multiplication question is not an adequate security control.
- Store credentials and device pairing secrets in platform secure storage.
- Apply least privilege and encrypt data in transit and at rest.
- Collect only the minimum telemetry needed for family controls.
- Provide transparent parent-visible activity summaries; do not implement covert surveillance.
- Preserve emergency access and essential communication at all times.
- Include a clear offline policy and recovery path if parent access or connectivity is lost.

## Delivery sequence

1. **Current Android prototype:** stabilize TEO AI, routines, parent authentication and a clearly labelled app-level bedtime/time-control demo.
2. **TEO AI Launcher:** build the child home screen and navigation as a separate launcher prototype.
3. **TEO Parent MVP:** build parent controls and a secure pairing/API contract against a test device.
4. **Virtual-device system prototype:** integrate AOSP/device-owner policy enforcement and test bedtime, reboot recovery, emergency access and bypass resistance.
5. **Hardware validation:** port only to supported devices after virtual tests pass; do not replace the phone's operating system before recovery and rollback are proven.

## Acceptance criteria for the first system prototype
- Parent can set bedtime and wake time.
- A test device enters and exits Night Mode at the configured times.
- Schedule survives app restart and device reboot.
- Child account cannot edit parent policy.
- Emergency functions remain accessible.
- Loss of network does not disable the last valid local policy.
- Automated tests cover time boundaries, overnight schedules, daylight-saving changes and manual clock changes.
