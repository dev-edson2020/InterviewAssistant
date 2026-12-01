create or replace function interview_private.prepare_audio_pronunciation(source_text text)
returns text language plpgsql immutable security definer set search_path = ''
as $function$
declare spoken text := coalesce(source_text, '');
begin
  spoken := regexp_replace(spoken, '(^|[^[:alnum:]_])C#([^[:alnum:]_]|$)', '\1C sharp\2', 'gi');
  spoken := regexp_replace(spoken, '(^|[^[:alnum:]_])\.NET([^[:alnum:]_]|$)', '\1dot net\2', 'gi');
  spoken := regexp_replace(spoken, '\mAPIs\M', 'A, Pê, Is', 'gi');
  spoken := regexp_replace(spoken, '\mAPI\M', 'A, Pê, I', 'gi');
  spoken := regexp_replace(spoken, '\mAzure\s+DevOps\M', 'Éjur Dev Óps', 'gi');
  spoken := regexp_replace(spoken, '\mPull Requests\M', 'Púl Riquésts', 'gi');
  spoken := regexp_replace(spoken, '\mPull Request\M', 'Púl Riquést', 'gi');
  spoken := regexp_replace(spoken, '\mPipelines\M', 'Páip láins', 'gi');
  spoken := regexp_replace(spoken, '\mPipeline\M', 'Páip láin', 'gi');
  spoken := regexp_replace(spoken, '\mEngineering\M', 'Ênginíring', 'gi');
  spoken := regexp_replace(spoken, '\mITIX\M', 'Ítics', 'gi');
  spoken := regexp_replace(spoken, '\mSQL\s+Server\M', 'Ésse, Quê, Éle Sérver', 'gi');
  spoken := regexp_replace(spoken, '\mPostgreSQL\M', 'Póst-gres Quê Éle', 'gi');
  spoken := regexp_replace(spoken, '\mPostgres\M', 'Póst-gres', 'gi');
  spoken := regexp_replace(spoken, '\mMudBlazor\M', 'Mâd Blêizor', 'gi');
  spoken := regexp_replace(spoken, '\mSpring\s+Boot\M', 'Spríng Bút', 'gi');
  spoken := regexp_replace(spoken, '\mTypeScript\M', 'Táip Script', 'gi');
  spoken := regexp_replace(spoken, '\mSignalR\M', 'Signal er', 'gi');
  spoken := regexp_replace(spoken, '\mRabbitMQ\M', 'Rábit M Q', 'gi');
  spoken := regexp_replace(spoken, '\mKeycloak\M', 'Quêi clôc', 'gi');
  spoken := regexp_replace(spoken, '\mFlyway\M', 'Flái uêi', 'gi');
  spoken := regexp_replace(spoken, '\mDocker\M', 'Dóquer', 'gi');
  spoken := regexp_replace(spoken, '\mBlazor\M', 'Blêizor', 'gi');
  spoken := regexp_replace(spoken, '\mAngular\M', 'Ângular', 'gi');
  spoken := regexp_replace(spoken, '\mKubernetes\M', 'Kubernétis', 'gi');
  spoken := regexp_replace(spoken, '\mKafka\M', 'Cáfka', 'gi');
  spoken := regexp_replace(spoken, '\mSaaS\M', 'Sáss', 'gi');
  spoken := regexp_replace(spoken, '\mAzure\M', 'Éjur', 'gi');
  spoken := regexp_replace(spoken, '\mDevOps\M', 'Dev Óps', 'gi');
  spoken := regexp_replace(spoken, '\mREST\M', 'Rést', 'gi');
  spoken := regexp_replace(spoken, '\mHTTPS\M', 'Agá, Tê, Tê, Pê, Ésse', 'gi');
  spoken := regexp_replace(spoken, '\mHTTP\M', 'Agá, Tê, Tê, Pê', 'gi');
  spoken := regexp_replace(spoken, '\mJWT\M', 'Jota, Dáblio, Tê', 'gi');
  spoken := regexp_replace(spoken, '\mJSON\M', 'Jêisson', 'gi');
  spoken := regexp_replace(spoken, '\mURL\M', 'U, Érre, Éle', 'gi');
  spoken := regexp_replace(spoken, '\mRFID\M', 'Érre, Éfe, I, Dê', 'gi');
  spoken := regexp_replace(spoken, '\mERP\M', 'Ê, Érre, Pê', 'gi');
  spoken := regexp_replace(spoken, '\mSQL\M', 'Ésse, Quê, Éle', 'gi');
  return spoken;
end
$function$;