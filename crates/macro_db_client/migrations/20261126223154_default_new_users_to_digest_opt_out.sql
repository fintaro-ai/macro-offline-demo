SET LOCAL lock_timeout = '2s';

CREATE FUNCTION maintain_user_digest_preference() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        DELETE FROM public.user_notification_type_preference
        WHERE user_id = OLD.id AND notification_event_type = 'email-digest-notification';
        RETURN OLD;
    END IF;

    INSERT INTO public.user_notification_type_preference (user_id, notification_event_type)
    VALUES (NEW.id, 'email-digest-notification')
    ON CONFLICT (user_id, notification_event_type) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TRIGGER maintain_user_digest_preference
AFTER INSERT OR DELETE ON "User"
FOR EACH ROW EXECUTE FUNCTION maintain_user_digest_preference();
