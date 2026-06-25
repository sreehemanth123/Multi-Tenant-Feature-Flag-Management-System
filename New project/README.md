# Multi-Tenant Feature Flag Management System

A small SaaS-style feature flag management system built for the SDE Pragmatist assignment.

The project contains one Node.js backend and three separate frontend pages:

- Super Admin app for creating organizations
- Organization Admin app for signup, login, and feature flag management
- End User app for checking whether a feature is enabled for an organization

## Tech Stack

- Backend: Node.js HTTP server
- Frontend: HTML, CSS, JavaScript
- Database: Persistent JSON file storage
- Authentication: Custom token-based authentication
- Third-party auth providers: Not used

## Features

- Super Admin login with static credentials
- Create and view organizations
- Organization Admin signup and login
- Organization-scoped feature flag creation
- Enable, disable, and delete feature flags
- End User feature availability check
- Persistent storage for organizations, users, roles, and feature flags

## Folder Structure

```text
multi-tenant-feature-flags/
  backend/
    server.js
    data/
      db.json
  public/
    admin/
      index.html
      script.js
    super-admin/
      index.html
      script.js
    user/
      index.html
      script.js
    shared.css
  screenshots/
  package.json
  README.md
```

## How To Run

Open a terminal inside the project folder:

```powershell
cd "C:\Users\ASUS\Documents\New project"
```

Start the project:

```powershell
npm.cmd start
```

If you are using Command Prompt instead of PowerShell, this also works:

```cmd
npm start
```

Then open these URLs in Chrome:

- Super Admin: http://localhost:3000/super-admin
- Organization Admin: http://localhost:3000/admin
- End User: http://localhost:3000/user

## Default Super Admin Login

```text
Email: super@byepo.com
Password: super123
```

## Demo Flow

1. Open the Super Admin app.
2. Login using the default Super Admin credentials.
3. Create an organization, for example `Hemanth`.
4. Copy the organization slug, for example `hemanth`.
5. Open the Organization Admin app.
6. Sign up using the same organization slug.
7. Create a feature flag, for example `new-dashboard`.
8. Enable or disable the feature flag.
9. Open the End User app.
10. Enter the organization slug and feature key to check whether the feature is enabled.

## Persistent Storage

The app stores data in:

```text
backend/data/db.json
```

The file is created automatically on first run.

Stored data includes:

- Organisations
- Users
- Roles
- Feature flags

## Screenshots

Screenshots are available in the `screenshots` folder.

![Super Admin](screenshots/super-admin.png)

![Organization Admin](screenshots/admin.png)

![End User](screenshots/user.png)

## GitHub Upload Steps

```powershell
git init
git add .
git commit -m "Initial feature flag management system"
git branch -M main
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

Replace `YOUR_GITHUB_REPOSITORY_URL` with your GitHub repository link.
