# Earlier upgrades

These notes describe historical version transitions. Before any upgrade, verify backups of the server and each device, close older tabs and upgrade the server and clients together. See the [recovery guide](../deployment/RECOVERY.md) and [current file format](../specifications/README.md).

**Upgrading from 0.25** — Back up the server and preserve each replica. Update the server first, then all devices. Close older tabs. Sync each replica against the intact server to upgrade numeric positions to event checkpoints. Avoid mixed versions. The portable format stays at 1.20 and the documentation criteria stay at 0.25.0.

**Upgrading from 0.24** — Back up all devices and the server. Update the server and clients together and close older tabs. Existing databases stay in evaluation mode. Review account names and credentials for ambiguous identities before restarting. The portable format remains 1.20. The updated reader checks ZIP structure and names before loading file contents.

**Upgrading from 0.23** — Back up the server and replicas, update the server and all clients, and close older tabs before sharing service reports or analytical procedures. Their history uses portable format 1.20. Existing files remain readable. No database migration is needed.

**Upgrading from 0.22** — Back up the server and all devices. Upgrade the server and every replica and close older tabs before using annual report reviews or retained annual PDFs. These use portable format 1.19. No database migration is required.

**Upgrading from 0.21** — Back up all devices and the server. Upgrade the server and every replica and close older tabs before sharing key audit matters. These use portable format 1.18. No database migration is required.

**Upgrading from 0.20** — Back up each device and the server. Upgrade the server and every replica, then close older tabs before sharing governance registers or retained communications. These use portable format 1.17. No database migration is required.

**Upgrading from 0.19** — Back up the server and all devices, upgrade the server and every replica, and close older tabs before sharing claims registers or counsel responses. These require portable format 1.16. No database migration is needed.

**Upgrading from 0.18** — Back up the server and all devices. Upgrade the server and every replica before sharing the new laws register. Close older tabs. Register history uses portable format 1.15 and requires no database migration.

**Upgrading from 0.17** — Back up all devices and the server. Upgrade the server and every replica, then close older tabs before sharing written representations or response PDFs. These use portable format 1.14. No database migration is required.

**Upgrading from 0.16** — Back up the server and all devices. Upgrade all replicas before sharing related party registers and close older tabs. These records use portable format 1.13. No new database migration is required.

**Upgrading from 0.15** — Back up each replica and upgrade the server and all clients together before sharing group audit records. Close older tabs. No new database migration is required. Group history uses portable format 1.12.

**Upgrading from 0.14** — Back up the server and every replica. Upgrade the server and clients before filing and close older tabs. No new database migration is required for 0.14 databases.

**Upgrading from 0.13** — Back up devices and the server. Apply the [PostgreSQL migration](../deployment/README.md) before starting the new server. SQLite creates its firm table on startup. Upgrade clients and reopen older tabs.
