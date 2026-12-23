import { authenticated } from "../_shared/authenticated.ts";
import { placesRequest } from "../_shared/places.ts";

Deno.serve(authenticated("POST", (request) => placesRequest(request, "placeId")));
