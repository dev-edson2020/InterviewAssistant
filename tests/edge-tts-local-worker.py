"""Run the real agent processing path only against a loopback test instance."""

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'audio-agent'))
import agent

request = json.load(sys.stdin)
if not re.fullmatch(r'http://127\.0\.0\.1:\d+', request['url']):
    raise SystemExit('Apenas Supabase local é permitido.')
agent.PROJECT = request['url']
cloud = object.__new__(agent.Supabase)
cloud.key = request['key']
cloud.token = request['token']
cloud.expires = float('inf')
settings = agent.Settings(request['voice'], request['speed'], 280, 560, 10, Path('unused'))
agent.process(cloud, request['job'], settings)
