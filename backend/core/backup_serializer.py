from django.core.serializers.json import Serializer as JSONSerializer, Deserializer


class Serializer(JSONSerializer):
    def handle_field(self, obj, field):
        # Keep JWT IDs/revocations for restoration, never copy raw credentials.
        if obj._meta.label_lower == 'token_blacklist.outstandingtoken' and field.name == 'token':
            self._current[field.name] = ''
        else:
            super().handle_field(obj, field)
