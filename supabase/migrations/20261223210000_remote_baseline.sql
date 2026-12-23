


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  INSERT INTO public.user_info (
    id,
    google_id,
    email,
    name,
    picture
  )
  VALUES (
    new.id,
    new.raw_user_meta_data->>'provider_id',
    new.email,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_google_refresh_token"("p_user_id" "uuid", "p_refresh_token" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  insert into public.google_credentials (user_id, refresh_token)
  values (p_user_id, p_refresh_token)
  on conflict (user_id)
  do update set
    refresh_token = excluded.refresh_token,
    updated_at = now();
end;
$$;


ALTER FUNCTION "public"."update_google_refresh_token"("p_user_id" "uuid", "p_refresh_token" "text") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."google_credentials" (
    "user_id" "uuid" NOT NULL,
    "refresh_token" "text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."google_credentials" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."userCalendarPreferences" (
    "id" "text" NOT NULL,
    "palette" "jsonb",
    "groups" "jsonb",
    "hiddenCalendars" "jsonb"
);


ALTER TABLE "public"."userCalendarPreferences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."userInfo" (
    "id" "text" NOT NULL,
    "email" "text" NOT NULL,
    "name" "text" NOT NULL,
    "picture" "text" NOT NULL,
    "refreshToken" "text" NOT NULL
);


ALTER TABLE "public"."userInfo" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_calendar_preferences" (
    "id" "uuid" NOT NULL,
    "google_id" "text" NOT NULL,
    "palette" "jsonb",
    "groups" "jsonb",
    "hiddenCalendars" "jsonb"
);


ALTER TABLE "public"."user_calendar_preferences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_info" (
    "id" "uuid" NOT NULL,
    "google_id" "text" NOT NULL,
    "email" "text" NOT NULL,
    "name" "text" NOT NULL,
    "picture" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_info" OWNER TO "postgres";


ALTER TABLE ONLY "public"."google_credentials"
    ADD CONSTRAINT "google_credentials_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."userCalendarPreferences"
    ADD CONSTRAINT "userCalendarPreferences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."userInfo"
    ADD CONSTRAINT "userInfo_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_calendar_preferences"
    ADD CONSTRAINT "user_calendar_preferences_google_id_key" UNIQUE ("google_id");



ALTER TABLE ONLY "public"."user_calendar_preferences"
    ADD CONSTRAINT "user_calendar_preferences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_info"
    ADD CONSTRAINT "user_info_google_id_key" UNIQUE ("google_id");



ALTER TABLE ONLY "public"."user_info"
    ADD CONSTRAINT "user_info_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."google_credentials"
    ADD CONSTRAINT "google_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_calendar_preferences"
    ADD CONSTRAINT "user_calendar_preferences_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_info"
    ADD CONSTRAINT "user_info_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Users can insert their own preferences" ON "public"."user_calendar_preferences" FOR INSERT WITH CHECK (("auth"."uid"() = "id"));



CREATE POLICY "Users can insert their own profile" ON "public"."user_info" FOR INSERT TO "authenticated" WITH CHECK (("id" = "auth"."uid"()));



CREATE POLICY "Users can read their own profile" ON "public"."user_info" FOR SELECT TO "authenticated" USING (("id" = "auth"."uid"()));



CREATE POLICY "Users can update their own preferences" ON "public"."user_calendar_preferences" FOR UPDATE USING (("auth"."uid"() = "id")) WITH CHECK (("auth"."uid"() = "id"));



CREATE POLICY "Users can update their own profile" ON "public"."user_info" FOR UPDATE TO "authenticated" USING (("id" = "auth"."uid"())) WITH CHECK (("id" = "auth"."uid"()));



CREATE POLICY "Users can view their own preferences" ON "public"."user_calendar_preferences" FOR SELECT USING (("auth"."uid"() = "id"));



ALTER TABLE "public"."google_credentials" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."userCalendarPreferences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_calendar_preferences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_info" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_google_refresh_token"("p_user_id" "uuid", "p_refresh_token" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_google_refresh_token"("p_user_id" "uuid", "p_refresh_token" "text") TO "service_role";



GRANT ALL ON TABLE "public"."google_credentials" TO "anon";
GRANT ALL ON TABLE "public"."google_credentials" TO "authenticated";
GRANT ALL ON TABLE "public"."google_credentials" TO "service_role";



GRANT ALL ON TABLE "public"."userCalendarPreferences" TO "anon";
GRANT ALL ON TABLE "public"."userCalendarPreferences" TO "authenticated";
GRANT ALL ON TABLE "public"."userCalendarPreferences" TO "service_role";



GRANT ALL ON TABLE "public"."userInfo" TO "anon";
GRANT ALL ON TABLE "public"."userInfo" TO "authenticated";
GRANT ALL ON TABLE "public"."userInfo" TO "service_role";



GRANT ALL ON TABLE "public"."user_calendar_preferences" TO "anon";
GRANT ALL ON TABLE "public"."user_calendar_preferences" TO "authenticated";
GRANT ALL ON TABLE "public"."user_calendar_preferences" TO "service_role";



GRANT ALL ON TABLE "public"."user_info" TO "anon";
GRANT ALL ON TABLE "public"."user_info" TO "authenticated";
GRANT ALL ON TABLE "public"."user_info" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
