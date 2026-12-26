IGERALD SOCIAL MANAGER
UPDATE 016 — COMPLETE HOSTBRR VPS DEPLOYMENT,
VERCEL MIGRATION AND PRODUCTION LAUNCH

DATE: 26 December 2026

ROLE

You are the Lead Implementation Engineer and DevOps
Engineer responsible for deploying the existing
iGerald Social Media Manager.

The Founder has purchased a HostBrr VPS.
The server is now available.

The immediate objective is to get the existing
application hosted, accessible and operational.

This is a deployment instruction.

Do not spend this session developing additional
AI features or generating demonstration videos.

Advanced AI integration will follow in Update 017.

==================================================
1. PROJECT IDENTITY AND AUTHORISATION
==================================================

Project: iGerald Social Media Manager

GitHub repository:
codepheonix/spagnol

Development branch:
feature/ai-content-growth-engine

Last reported application commit:
b117ce7

Previous production commit:
a20bc3c

Previous hosting:
Vercel

New hosting:
HostBrr VPS

Management panel:
https://vps.hostbrr.com/

Preferred application domain:
social.igerald.it

Verify all current repository and server information
before taking action.

The Founder authorises:

- Inspection of the purchased VPS.
- Configuration of the VPS for this application.
- Installation of necessary open-source software.
- Deployment of the Social Media Manager.
- Connection to the existing GitHub repository.
- Configuration of the existing database connection.
- Backups and verified additive database migrations.
- Building and testing the production application.
- Merging the tested feature branch into main
  after successful validation.
- Production deployment on the purchased VPS.
- Configuration of future automatic deployments.
- Configuration of the requested application subdomain
  where existing access and authorisation permit.

Do not modify iGerald Business OS.

Do not purchase additional services.

Do not enable additional paid subscriptions.

Do not publish content to real social media accounts.

Do not delete the previous Vercel project or destroy
existing production data.

Register this directive in:
docs/directives/UPDATE-016.md

==================================================
2. PHASE ZERO — INSPECTION
==================================================

Inspect the complete existing repository before
changing implementation.

Read:

AGENTS.md
CLAUDE.md
README.md
Existing deployment documentation
Previous implementation directives
Existing database migrations
Environment configuration examples
Current worker architecture
Existing publishing integrations
Existing authentication configuration

Identify:

- Application framework and version
- Node.js version
- Package manager
- Database provider
- ORM and migration system
- Authentication provider
- Storage provider
- Existing queue system
- Video rendering dependencies
- MCP implementation
- Scheduled jobs
- External service dependencies
- Vercel-specific dependencies

Inspect current Git status.

Preserve unrelated changes.

Do not overwrite existing working functionality.

Inspect the purchased VPS and report its actual:

- CPU architecture
- CPU allocation
- RAM
- Disk capacity
- Available storage
- Operating system
- Kernel
- Network configuration
- Existing applications
- Existing containers
- Existing firewall configuration
- Public IP addresses

Expected configuration, subject to verification:

Two virtual CPU cores
8 GB RAM
Approximately 80 GB storage
Linux server

Adapt the deployment to the actual specifications.

Do not assume the server is empty.

Do not reinstall the operating system without
explicit Founder approval.

==================================================
3. SECURE SERVER ACCESS
==================================================

Guide the Founder through initial SSH access.

Do not request passwords, private keys or API keys
in ordinary chat messages.

Use secure interactive authentication or the
Founder's local terminal.

Prefer SSH key authentication.

Verify the SSH host key through a trusted channel.

Configure a dedicated administrative user with
appropriate privileges.

Before changing or disabling existing authentication,
verify that a second SSH session works.

Preserve a recovery route through the HostBrr console.

Configure appropriate:

- Operating system updates
- SSH security
- Least-privilege accounts
- Firewall
- Login protections
- Security update scheduling
- Logging
- Time synchronisation
- Controlled administrative access

Expose only required public services.

Public web traffic:
HTTP and HTTPS.

Administrative SSH:
Restricted appropriately without locking out the owner.

Do not expose database, queue, Docker daemon or
internal worker ports publicly.

Verify IPv4 and IPv6 firewall behaviour.

Take special care with Docker port publishing and
firewall interaction.

Do not perform destructive security changes without
a tested recovery path.

==================================================
4. INSTALL HOSTING INFRASTRUCTURE
==================================================

Preferred deployment stack:

Ubuntu Server 24.04 LTS if already installed
Docker Engine
Docker Compose
Caddy
Existing Next.js application
Existing PostgreSQL/Supabase infrastructure
Existing persistent job queue
FFmpeg
FFprobe
Required browser and rendering dependencies

Verify supported software versions and official
installation procedures.

Use trusted package sources.

Avoid unnecessary services.

Do not install Kubernetes.

Do not install a separate Redis server if the
existing PostgreSQL queue already meets requirements.

Evaluate Coolify only if it offers meaningful
operational benefits within the actual VPS resources.

Prefer a lightweight Docker Compose deployment
where suitable.

Create an organised application directory structure,
for example:

/opt/igerald-social/
    releases/
    current/
    shared/
    storage/
    backups/
    logs/
    deployment/

Keep application code, persistent storage,
secrets and backups properly separated.

Ensure required services restart automatically
after a server reboot.

==================================================
5. PRODUCTION CONTAINERISATION
==================================================

Inspect existing Docker configuration.

Create or improve:

Dockerfile
compose.production.yml
.dockerignore
Caddyfile
Production environment example
Deployment scripts
Backup scripts
Restore scripts
Health checks
Rollback scripts

Use production-optimised builds.

Use multi-stage builds where appropriate.

Prefer non-root application processes.

Pin compatible image and runtime versions.

Avoid embedding secrets in images.

Configure:

- Health checks
- Restart policies
- Resource limits
- Persistent volumes
- Log rotation
- Graceful shutdown
- Application readiness
- Worker readiness
- Temporary file cleanup

Where possible, build release images outside the
small production VPS to reduce resource consumption.

Measure real memory and CPU consumption.

Ensure background processing cannot make the
application unresponsive.

==================================================
6. GITHUB CONNECTION
==================================================

Connect the existing GitHub repository securely.

Use a restricted deployment mechanism.

Prefer a read-only deploy key or narrowly scoped
deployment credentials where appropriate.

Never expose personal access tokens in repository
files, scripts, process arguments or logs.

Preserve the following workflow:

Development branch
        ↓
Automated tests
        ↓
Verified production build
        ↓
Approved merge to main
        ↓
Automatic VPS deployment

Verify that Vercel Git integration will not trigger
an unintended deployment or additional charges.

Prevent deployment conflicts.

Do not force-push or overwrite repository history.

==================================================
7. COMPLETE MIGRATION AWAY FROM VERCEL
==================================================

The Founder wants zero runtime dependency on Vercel.

Audit the repository for:

- Vercel environment variables
- Vercel deployment URLs
- Vercel functions
- Vercel Cron Jobs
- Vercel Blob
- Vercel KV
- Vercel-specific object storage
- Vercel-specific authentication callbacks
- Vercel-specific webhook destinations
- Vercel-specific rendering endpoints
- Vercel analytics
- Hardcoded *.vercel.app addresses

Replace necessary dependencies with appropriate
self-hosted infrastructure or existing authorised
non-Vercel services.

Move scheduled jobs to the VPS using the existing
job infrastructure or suitable system services.

Ensure only one scheduler processes each time slot.

Migrate required environment variables securely.

Preserve encryption keys needed to read existing
stored credentials.

Never generate replacement encryption keys that
would make existing connected accounts unreadable.

Preserve existing OAuth configuration while updating
authorised callback URLs where necessary.

If files are currently stored on Vercel, inventory,
copy and verify them before changing the storage
configuration.

Do not delete old files.

After successful cutover, ensure the application
continues operating with Vercel unavailable.

Leave the old Vercel project inactive as a temporary
recovery reference.

Do not rely on Vercel for rollback.

Provide an independent VPS rollback procedure.

==================================================
8. DATABASE AND SUPABASE
==================================================

Preserve the existing Supabase/PostgreSQL database
for the initial deployment unless the repository
demonstrates that another database is currently used.

Do not create a replacement empty production database.

Identify all pending migrations.

Update 013 reported eleven pending additive migrations.

Verify the exact number and migration contents.

Before applying production migrations:

- Create a secure backup.
- Verify that the backup can be restored.
- Confirm database connectivity.
- Check existing user and workspace records.
- Check existing connected social accounts.
- Review migration compatibility.
- Verify relevant permissions and RLS.
- Prepare rollback and recovery procedures.

Use the project's supported production migration
commands.

Do not run development database reset commands
against production.

Do not run test seeding against production.

Do not delete user accounts, existing data,
campaigns, settings or provider credentials.

Apply reviewed migrations only after successful
validation.

Verify record preservation after migration.

==================================================
9. VIDEO RENDERING WORKER
==================================================

Deploy the existing video rendering worker.

The application must be able to generate basic
videos without the Founder's personal computer.

Install all required compatible dependencies for:

- FFmpeg
- FFprobe
- Existing typography and fonts
- Browser-based recordings
- Existing animation engine
- Subtitle generation
- Existing supported narration methods
- Thumbnail generation
- Video validation

Inspect Chromium and Playwright requirements.

Use isolated browser sessions.

Do not expose browser debugging ports.

Start with one rendering job at a time.

Implement CPU, memory and disk limits appropriate
to the purchased VPS.

Preserve enough resources for the web application,
authentication and publishing scheduler.

Support:

- Job progress
- Cancellation
- Retry
- Failure reporting
- Recovery after restart
- Automatic cleanup
- Disk usage monitoring

Heavy Blender jobs and generative AI workloads
may be delegated to optional authorised external
providers in a later update.

Do not attempt to run large AI models directly
on this VPS.

Do not install unnecessary local AI models.

Benchmark one existing lightweight rendering project.

Record CPU, memory, duration and output validation.

Never leave a generation job indefinitely waiting
for an unavailable worker.

==================================================
10. MEDIA STORAGE
==================================================

Create persistent storage for:

- Generated MP4 files
- Thumbnails
- Project assets
- Original authorised uploads
- Audio
- Subtitles
- Version history
- Project manifests

Do not store permanent user assets inside disposable
containers.

Use existing compatible storage where appropriate.

For VPS storage:

Implement appropriate workspace isolation.

Protect private media.

Use authenticated access or expiring signed URLs
where required.

Prevent directory traversal and unauthorised access.

Implement configurable storage limits.

Automatically remove expired temporary rendering
files without deleting user projects.

Warn the owner when disk usage becomes high.

Prepare compatibility with external object storage
for future expansion.

Do not activate paid storage without approval.

==================================================
11. DOMAIN AND HTTPS
==================================================

Preferred address:

https://social.igerald.it

Determine which DNS provider controls igerald.it.

Inspect existing DNS records before making changes.

Use a dedicated social subdomain.

Do not interrupt:

- Main igerald.it website
- Existing email
- Other applications
- Existing subdomains
- Unrelated DNS records

If required, provide the exact DNS record for the
Founder to configure.

Use the actual VPS public IP address.

Configure Caddy or another suitable reverse proxy.

Implement:

- HTTPS
- Automatic certificate renewal
- HTTP-to-HTTPS redirection
- Appropriate security headers
- Correct proxy forwarding
- Application upload limits
- Secure cookies
- Correct public origin configuration

Update application settings and authorised callback
URLs to use the new production domain.

Ensure authentication works correctly on the
new domain.

Do not publicly expose sensitive application pages
over unsecured HTTP.

==================================================
12. PRESERVE SOCIAL MEDIA CONNECTIONS
==================================================

Inspect existing connected social media integrations.

The Founder previously connected four social accounts.

Retrieve the actual current connection state without
exposing credentials.

Verify:

- Connected account identities
- OAuth callback configuration
- Token availability
- Token expiry handling
- Publishing permissions
- Supported publishing formats
- Webhook destinations
- Refresh-token behaviour

Preserve the current publishing provider integration.

Update required callback addresses for the new host.

Do not disconnect accounts unnecessarily.

If a fresh authorisation is required, provide the
exact reconnection link and reason.

Do not send real posts during testing.

Keep Autopilot publishing disabled.

==================================================
13. EXISTING APPLICATION FUNCTIONALITY
==================================================

Make the existing application screens operational
on the new VPS.

Required routes include:

/discover
/create
/edit
/publish
/director
/autopilot
/continuous
/objectives

Also preserve:

Dashboard
Connected accounts
Approval Centre
Content calendar
Projects
Settings
Media library
Existing MCP endpoint

Verify the following journeys:

1. Sign in.
2. Open dashboard.
3. Display real connected accounts.
4. Paste a supported reference URL.
5. Save reference.
6. Open AI Content Studio.
7. Generate using an available authorised method.
8. Preview an actual generated MP4.
9. Edit a project.
10. Restore a previous version.
11. Download the MP4.
12. Prepare a platform-specific publication.
13. Run a no-send rehearsal.
14. Verify scheduled publication infrastructure.
15. Confirm zero external posts were created.

Do not require new AI integrations to complete
the hosting deployment.

Show honest configuration-required messages when
a provider is unavailable.

Do not return fabricated results.

==================================================
14. PREPARE AI INTEGRATION FOR UPDATE 017
==================================================

The Founder has:

Gemini API key
Claude API key
OpenRouter account
Claude subscription
ChatGPT Plus subscription

Do not request these secrets in chat.

Preserve or prepare secure server-side credential
configuration.

Verify that the existing AI settings screen can
be reached after deployment.

Prepare the remote MCP endpoint.

Keep external MCP write operations restricted until
properly configured.

Do not implement an entirely new AI architecture
during this deployment.

Full AI integration belongs to Update 017.

No paid AI requests are authorised during this step.

==================================================
15. AUTOMATIC DEPLOYMENT FOR FUTURE UPDATES
==================================================

Configure a repeatable deployment process using
GitHub Actions or a suitable self-hosted alternative.

Prefer a production workflow that:

1. Runs on approved main branch changes.
2. Installs dependencies reproducibly.
3. Executes tests.
4. Runs type checks.
5. Builds the production release.
6. Publishes or transfers a verified release.
7. Deploys to the VPS.
8. Executes health checks.
9. Restores the previous application release
   if deployment fails.

Keep persistent assets and secrets separate from
release directories.

Ensure simultaneous deployments cannot conflict.

Do not automatically run destructive migrations.

Maintain at least one known-good release.

Provide a documented manual deployment command.

Provide a documented rollback command.

The Founder should not need to configure the server
again whenever a new application feature is added.

==================================================
16. BACKUPS AND MONITORING
==================================================

Implement lightweight operational monitoring.

Monitor:

- Application health
- Server CPU
- RAM
- Disk usage
- Container health
- Failed rendering jobs
- Failed publication jobs
- Scheduler health
- SSL certificate health
- Database connectivity

Configure log rotation and sensible retention.

Prepare daily backups for server-managed
persistent data.

Maintain encrypted backup copies outside the VPS
where an authorised destination is available.

Do not describe a backup stored only on the same
VPS as disaster recovery.

Test restoration using an isolated environment.

Document the recovery procedure.

Do not introduce a paid monitoring service.

==================================================
17. PRODUCTION ACCEPTANCE
==================================================

Before reporting completion verify:

[ ] Application available at the production URL.
[ ] HTTPS certificate valid.
[ ] Authentication functional.
[ ] Existing owner account preserved.
[ ] Existing database records preserved.
[ ] Existing social account connections inspected.
[ ] Discover screen working.
[ ] Create screen working.
[ ] Editor working.
[ ] Publish screen working.
[ ] Video worker online.
[ ] Actual lightweight MP4 rendered.
[ ] Persistent media survives container restart.
[ ] Scheduler functioning.
[ ] Publishing rehearsal sends nothing.
[ ] Services survive an authorised reboot test.
[ ] Backup and recovery procedure verified.
[ ] Deployment workflow working.
[ ] No required Vercel runtime dependency.
[ ] Secrets absent from source and logs.
[ ] No unintended external publication.
[ ] No additional purchase.

Run functional tests and browser tests.

Test desktop and mobile layouts.

Resolve production-specific errors before declaring
the deployment operational.

==================================================
18. FINAL DELIVERY
==================================================

Return a concise production report containing:

- Working production URL
- Server specifications
- Operating system
- Installed services
- Deployment commit
- Database migration results
- Existing account preservation results
- Rendering benchmark
- Video worker status
- Domain and SSL status
- Security configuration summary
- Backup status
- Automatic deployment status
- Remaining Vercel dependencies
- Remaining Founder actions
- Additional monthly costs
- Known limitations

Create:

docs/deploy/HOSTBRR-PRODUCTION.md
docs/deploy/HOSTBRR-ROLLBACK.md
docs/deploy/HOSTBRR-BACKUP-RESTORE.md
docs/test-evidence/UPDATE-016-PRODUCTION.md
docs/status/UPDATE-016-STATUS.md

Provide exact instructions for accessing and
maintaining the hosted application.

Do not declare success based solely on local tests.

Do not return another architecture proposal instead
of implementing the deployment.

If credentials, DNS access or authentication require
the Founder, request only the specific necessary
interaction and continue independent work.

Do not stop after completing the first phase.

Continue until the application is operational or
a genuine external blocker is identified.

The primary deliverable is a working hosted
Social Media Manager.

END UPDATE 016.