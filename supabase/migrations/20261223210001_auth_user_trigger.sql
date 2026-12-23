-- This trigger lives in the managed auth schema and is excluded from the public schema dump.
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
