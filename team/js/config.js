/* Where the portal's database lives. The key below is the PUBLIC "anon" key: it is safe to
   ship in a web page because every table is protected by Row Level Security in the database.
   Never put the service_role / secret key here. */
window.PORTAL_CONFIG = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ? { url: 'http://localhost:54321', key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk3ODY2MjU4LCJleHAiOjIxMTM0NDIyNTh9.9USz5FizK_avG_wq015wRxRjWEVdA19uRhT-JrS7Hpc' }
  : { url: 'https://iqgwphhhgseyaaixhuxh.supabase.co', key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlxZ3dwaGhoZ3NleWFhaXhodXhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxODI1MDksImV4cCI6MjExMjc1ODUwOX0.d6JtBjpCxG-TDjkDBV4e9fydkNbWyAYBDWq_eF8DwT8' };
