#include <math.h>
#include <stddef.h>
#include <stdlib.h>
#include <string.h>

#define MAX_VERTICES 512
#define INF_DISTANCE 1.0e30

enum CandidateReason {
  CANDIDATE_FEASIBLE = 0,
  CANDIDATE_RULE_MISSING = 1,
  CANDIDATE_RULE_INVALID = 2,
  CANDIDATE_BUFFER_UNCONFIGURED = 3,
  CANDIDATE_TEMPERATURE_MISSING = 4,
  CANDIDATE_TEMPERATURE_OUT_OF_RANGE = 5,
  CANDIDATE_DEADLINE_PASSED = 6,
  CANDIDATE_NO_ROUTE = 7,
  CANDIDATE_NGO_UNAVAILABLE = 8,
  CANDIDATE_NGO_CLOSED = 9,
  CANDIDATE_ARRIVAL_TOO_LATE = 10,
  CANDIDATE_NO_CAPACITY = 11,
  CANDIDATE_NO_FEASIBLE_NGO = 12,
  CANDIDATE_PREVIOUSLY_DECLINED = 13
};

enum DonationStatus {
  DONATION_NEEDS_REVIEW = 0,
  DONATION_UNMATCHED = 1,
  DONATION_PARTIALLY_ALLOCATED = 2,
  DONATION_PROPOSED = 3
};

typedef struct {
  int id;
  int quantity;
  int location;
  int has_temperature;
  double prepared_at_minutes;
  double temperature_c;
  char *food_type;
  char *storage_condition;
  int *excluded_ngo_ids;
  int excluded_count;
  char *storage_state;
  char *food_category;
} DonationInput;

typedef struct {
  int id;
  int location;
  int capacity;
  int open_minute;
  int close_minute;
  int is_available;
} NGOInput;

typedef struct {
  char *food_type;
  char *storage_condition;
  char *handling_rule;
  char *source_reference;
  char *version;
  char *reviewed_by;
  double minimum_temperature_c;
  double maximum_temperature_c;
  double reviewed_at_minutes;
  double effective_at_minutes;
  double expires_at_minutes;
  int maximum_handling_minutes;
  int verified;
} FoodRuleInput;

typedef struct {
  int from;
  int to;
  int travel_minutes;
  double distance_km;
} RoadInput;

typedef struct {
  int donation_id;
  int status;
  int reason;
  int unallocated_quantity;
  double deadline_at_minutes;
  double estimated_expiry_at_minutes;
} DonationResult;

typedef struct {
  int donation_id;
  int ngo_id;
  int reason;
  int travel_minutes;
  int allocated_quantity;
} CandidateResult;

typedef struct RoadNode {
  int destination;
  int travel_minutes;
  double distance_km;
  struct RoadNode *next;
} RoadNode;

typedef struct RuleNode {
  const FoodRuleInput *rule;
  struct RuleNode *next;
} RuleNode;

typedef struct {
  double deadline;
  int donation_index;
  int donation_id;
} DonationHeapItem;

typedef struct {
  int vertex;
  double distance;
} RouteHeapItem;

enum FoodWindowCategory {
  FOOD_RICE_GRAINS = 0,
  FOOD_CURRIES_DAL = 1,
  FOOD_DAIRY_SWEETS = 2,
  FOOD_ROTIS_BREAD = 3,
  FOOD_DRY_SNACKS = 4
};

enum FoodWindowStorage {
  STORAGE_ROOM = 0,
  STORAGE_FRIDGE = 1,
  STORAGE_FREEZER = 2
};

enum FoodUrgency {
  URGENCY_CRITICAL = 0,
  URGENCY_MODERATE = 1,
  URGENCY_STABLE = 2
};

static int contains_case_insensitive(const char *text, const char *needle) {
  if (!text || !needle || !needle[0]) {
    return 0;
  }
  for (const char *start = text; *start; start++) {
    const char *left = start;
    const char *right = needle;
    while (*left && *right) {
      char a = *left >= 'A' && *left <= 'Z' ? (char)(*left + 32) : *left;
      char b = *right >= 'A' && *right <= 'Z' ? (char)(*right + 32) : *right;
      if (a != b) {
        break;
      }
      left++;
      right++;
    }
    if (!*right) {
      return 1;
    }
  }
  return 0;
}

static int food_window_category(const char *food_category) {
  if (contains_case_insensitive(food_category, "rice") ||
      contains_case_insensitive(food_category, "biryani") ||
      contains_case_insensitive(food_category, "biriyani") ||
      contains_case_insensitive(food_category, "grain")) {
    return FOOD_RICE_GRAINS;
  }
  if (contains_case_insensitive(food_category, "curry") ||
      contains_case_insensitive(food_category, "curries") ||
      contains_case_insensitive(food_category, "gravy") ||
      contains_case_insensitive(food_category, "dal") ||
      contains_case_insensitive(food_category, "daal") ||
      contains_case_insensitive(food_category, "lentil")) {
    return FOOD_CURRIES_DAL;
  }
  if (contains_case_insensitive(food_category, "dairy") ||
      contains_case_insensitive(food_category, "paneer") ||
      contains_case_insensitive(food_category, "sweet") ||
      contains_case_insensitive(food_category, "mithai") ||
      contains_case_insensitive(food_category, "milk") ||
      contains_case_insensitive(food_category, "curd")) {
    return FOOD_DAIRY_SWEETS;
  }
  if (contains_case_insensitive(food_category, "roti") ||
      contains_case_insensitive(food_category, "bread") ||
      contains_case_insensitive(food_category, "chapati")) {
    return FOOD_ROTIS_BREAD;
  }
  if (contains_case_insensitive(food_category, "snack") ||
      contains_case_insensitive(food_category, "bakery") ||
      contains_case_insensitive(food_category, "kachori") ||
      contains_case_insensitive(food_category, "samosa") ||
      contains_case_insensitive(food_category, "pakora")) {
    return FOOD_DRY_SNACKS;
  }
  return FOOD_RICE_GRAINS;
}

static int food_window_storage(const char *storage_state) {
  if (contains_case_insensitive(storage_state, "room") ||
      contains_case_insensitive(storage_state, "ambient")) {
    return STORAGE_ROOM;
  }
  if (contains_case_insensitive(storage_state, "fridge") ||
      contains_case_insensitive(storage_state, "refrigerat") ||
      contains_case_insensitive(storage_state, "chilled")) {
    return STORAGE_FRIDGE;
  }
  if (contains_case_insensitive(storage_state, "freez")) {
    return STORAGE_FREEZER;
  }
  return -1;
}

static int calculate_food_window(const char *food_category,
                                 const char *storage_state,
                                 double prepared_at_ms, double ambient_temp_c,
                                 double now_ms, double *expiry_at_ms,
                                 double *safe_hours, double *remaining_hours,
                                 int *urgency, int *category_out) {
  /* These project heuristics are not certified food-safety limits. */
  static const double base_hours[5][3] = {
      {5, 24, 168}, {6, 36, 168}, {4, 24, 120}, {12, 48, 240}, {36, 96, 336}};
  int category = food_window_category(food_category);
  int storage = food_window_storage(storage_state);
  if (!food_category || !food_category[0] || storage < 0 ||
      !isfinite(prepared_at_ms) || prepared_at_ms > now_ms ||
      !isfinite(now_ms) ||
      (storage == STORAGE_ROOM &&
       (!isfinite(ambient_temp_c) || ambient_temp_c < -50.0 ||
        ambient_temp_c > 70.0))) {
    return -1;
  }

  double hours = base_hours[category][storage];
  if (storage == STORAGE_ROOM) {
    double temp_factor = pow(0.65, (ambient_temp_c - 25.0) / 5.0);
    hours = fmax(1.5, fmin(hours * 1.5, hours * temp_factor));
  }

  double expiry = prepared_at_ms + hours * 3600000.0;
  double remaining = (expiry - now_ms) / 3600000.0;
  *expiry_at_ms = expiry;
  *safe_hours = hours;
  *remaining_hours = remaining;
  *urgency = remaining <= 2.0
                 ? URGENCY_CRITICAL
                 : remaining <= 6.0 ? URGENCY_MODERATE : URGENCY_STABLE;
  *category_out = category;
  return 0;
}

int estimate_food_window(const char *food_category, const char *storage_state,
                         double prepared_at_ms, double ambient_temp_c,
                         double now_ms, double *expiry_at_ms,
                         double *safe_hours, double *remaining_hours,
                         int *urgency, int *category_out) {
  if (!expiry_at_ms || !safe_hours || !remaining_hours || !urgency ||
      !category_out) {
    return -1;
  }
  return calculate_food_window(
      food_category, storage_state, prepared_at_ms, ambient_temp_c, now_ms,
      expiry_at_ms, safe_hours, remaining_hours, urgency, category_out);
}

static unsigned long hash_text(const char *text, unsigned long seed) {
  const unsigned char *cursor = (const unsigned char *)text;
  unsigned long hash = seed;
  while (*cursor) {
    hash ^= (unsigned long)*cursor++;
    hash *= 16777619UL;
  }
  return hash;
}

static unsigned long hash_rule_key(const char *food_type, const char *storage) {
  unsigned long hash = hash_text(food_type, 2166136261UL);
  hash ^= 255UL;
  hash *= 16777619UL;
  return hash_text(storage, hash);
}

static const char *rule_food_category(const char *food_type) {
  if (contains_case_insensitive(food_type, "rice")) return "rice";
  if (contains_case_insensitive(food_type, "biriyani") ||
      contains_case_insensitive(food_type, "biryani")) {
    return "biriyani";
  }
  if (contains_case_insensitive(food_type, "cooked meal") ||
      contains_case_insensitive(food_type, "meal") ||
      contains_case_insensitive(food_type, "cooked food")) {
    return "cooked meals";
  }
  if (contains_case_insensitive(food_type, "curry") ||
      contains_case_insensitive(food_type, "curries") ||
      contains_case_insensitive(food_type, "gravy") ||
      contains_case_insensitive(food_type, "dal") ||
      contains_case_insensitive(food_type, "daal") ||
      contains_case_insensitive(food_type, "lentil")) {
    return "curries";
  }
  if (contains_case_insensitive(food_type, "kachori")) return "kachori";
  if (contains_case_insensitive(food_type, "snack") ||
      contains_case_insensitive(food_type, "samosa") ||
      contains_case_insensitive(food_type, "pakora") ||
      contains_case_insensitive(food_type, "fried")) {
    return "snacks";
  }
  if (contains_case_insensitive(food_type, "bakery") ||
      contains_case_insensitive(food_type, "bread") ||
      contains_case_insensitive(food_type, "cake") ||
      contains_case_insensitive(food_type, "pastry")) {
    return "bakery";
  }
  if (contains_case_insensitive(food_type, "dairy") ||
      contains_case_insensitive(food_type, "milk") ||
      contains_case_insensitive(food_type, "curd") ||
      contains_case_insensitive(food_type, "yogurt") ||
      contains_case_insensitive(food_type, "paneer")) {
    return "dairy";
  }
  if (contains_case_insensitive(food_type, "sweet") ||
      contains_case_insensitive(food_type, "dessert") ||
      contains_case_insensitive(food_type, "laddu") ||
      contains_case_insensitive(food_type, "mithai")) {
    return "sweets";
  }
  if (contains_case_insensitive(food_type, "packaged") ||
      contains_case_insensitive(food_type, "sealed") ||
      contains_case_insensitive(food_type, "canned")) {
    return "packaged";
  }
  return "cooked meals";
}

static const char *rule_storage_condition(const char *storage) {
  if (contains_case_insensitive(storage, "ambient") ||
      contains_case_insensitive(storage, "room")) {
    return "ambient";
  }
  if (contains_case_insensitive(storage, "warm") ||
      contains_case_insensitive(storage, "hot-held") ||
      contains_case_insensitive(storage, "hot held")) {
    return "warm";
  }
  if (contains_case_insensitive(storage, "refrigerat") ||
      contains_case_insensitive(storage, "chilled") ||
      contains_case_insensitive(storage, "cold") ||
      contains_case_insensitive(storage, "frozen") ||
      contains_case_insensitive(storage, "freez") ||
      contains_case_insensitive(storage, "fridge")) {
    return "refrigerated";
  }
  return "ambient";
}

static int rule_key_matches(const FoodRuleInput *rule, const char *food_type,
                            const char *storage) {
  return strcmp(rule_food_category(rule->food_type),
                rule_food_category(food_type)) == 0 &&
         strcmp(rule_storage_condition(rule->storage_condition),
                rule_storage_condition(storage)) == 0;
}

static RuleNode **create_rule_map(const FoodRuleInput *rules, int rule_count,
                                  int *bucket_count_out) {
  int bucket_count = rule_count * 2 + 17;
  RuleNode **buckets =
      (RuleNode **)calloc((size_t)bucket_count, sizeof(RuleNode *));
  if (!buckets) {
    return NULL;
  }

  for (int i = 0; i < rule_count; i++) {
    if (!rules[i].food_type || !rules[i].storage_condition) {
      continue;
    }

    unsigned long key = hash_rule_key(
        rule_food_category(rules[i].food_type),
        rule_storage_condition(rules[i].storage_condition));
    int bucket = (int)(key % (unsigned long)bucket_count);
    RuleNode *entry = (RuleNode *)malloc(sizeof(RuleNode));
    if (!entry) {
      for (int j = 0; j < bucket_count; j++) {
        RuleNode *current = buckets[j];
        while (current) {
          RuleNode *next = current->next;
          free(current);
          current = next;
        }
      }
      free(buckets);
      return NULL;
    }
    entry->rule = &rules[i];
    entry->next = buckets[bucket];
    buckets[bucket] = entry;
  }

  *bucket_count_out = bucket_count;
  return buckets;
}

static const FoodRuleInput *find_rule(RuleNode **buckets, int bucket_count,
                                      const char *food_type,
                                      const char *storage, int *matches_out) {
  if (!food_type || !storage || !buckets || bucket_count <= 0) {
    *matches_out = 0;
    return NULL;
  }

  unsigned long key =
      hash_rule_key(rule_food_category(food_type),
                    rule_storage_condition(storage));
  int bucket = (int)(key % (unsigned long)bucket_count);
  const FoodRuleInput *result = NULL;
  *matches_out = 0;

  for (RuleNode *entry = buckets[bucket]; entry; entry = entry->next) {
    if (rule_key_matches(entry->rule, food_type, storage)) {
      result = entry->rule;
      (*matches_out)++;
    }
  }

  return result;
}

static void destroy_rule_map(RuleNode **buckets, int bucket_count) {
  if (!buckets) {
    return;
  }
  for (int i = 0; i < bucket_count; i++) {
    RuleNode *entry = buckets[i];
    while (entry) {
      RuleNode *next = entry->next;
      free(entry);
      entry = next;
    }
  }
  free(buckets);
}

static int rule_is_complete(const FoodRuleInput *rule, double now_minutes) {
  return rule && rule->verified && rule->handling_rule &&
         rule->handling_rule[0] && rule->source_reference &&
         rule->source_reference[0] && rule->version && rule->version[0] &&
         rule->reviewed_by && rule->reviewed_by[0] &&
         isfinite(rule->minimum_temperature_c) &&
         isfinite(rule->maximum_temperature_c) &&
         rule->minimum_temperature_c <= rule->maximum_temperature_c &&
         (rule->verified == 2 || rule->maximum_handling_minutes > 0) &&
         isfinite(rule->reviewed_at_minutes) &&
         isfinite(rule->effective_at_minutes) &&
         isfinite(rule->expires_at_minutes) &&
         rule->reviewed_at_minutes <= now_minutes &&
         rule->effective_at_minutes <= now_minutes &&
         rule->expires_at_minutes > now_minutes;
}

static int donation_rule_reason(const DonationInput *donation,
                                const FoodRuleInput *rule, int rule_matches,
                                double now_minutes, double safety_buffer,
                                double *deadline_out,
                                double *expiry_out) {
  *deadline_out = 0;
  *expiry_out = 0;
  if (rule_matches == 0 || !rule) {
    return CANDIDATE_RULE_MISSING;
  }
  if (rule_matches > 1 || !rule_is_complete(rule, now_minutes)) {
    return CANDIDATE_RULE_INVALID;
  }
  if (safety_buffer < 0 || !isfinite(safety_buffer)) {
    return CANDIDATE_BUFFER_UNCONFIGURED;
  }
  if (rule->verified != 2 &&
      safety_buffer >= rule->maximum_handling_minutes) {
    return CANDIDATE_RULE_INVALID;
  }
  if (!donation->has_temperature || !isfinite(donation->temperature_c)) {
    return CANDIDATE_TEMPERATURE_MISSING;
  }
  if (donation->temperature_c < rule->minimum_temperature_c ||
      donation->temperature_c > rule->maximum_temperature_c) {
    return CANDIDATE_TEMPERATURE_OUT_OF_RANGE;
  }
  if (!isfinite(donation->prepared_at_minutes) ||
      donation->prepared_at_minutes > now_minutes) {
    return CANDIDATE_RULE_INVALID;
  }

  if (rule->verified == 2) {
    double expiry_at_ms = 0;
    double safe_hours = 0;
    double remaining_hours = 0;
    int urgency = URGENCY_STABLE;
    int category = FOOD_RICE_GRAINS;
    const char *food_category =
        donation->food_category ? donation->food_category : donation->food_type;
    const char *storage_state =
        donation->storage_state ? donation->storage_state
                                : donation->storage_condition;
    if (calculate_food_window(
            food_category, storage_state,
            donation->prepared_at_minutes * 60000.0,
            donation->temperature_c, now_minutes * 60000.0, &expiry_at_ms,
            &safe_hours, &remaining_hours, &urgency, &category) != 0) {
      return CANDIDATE_RULE_INVALID;
    }
    *expiry_out = expiry_at_ms / 60000.0;
    if (safety_buffer >= *expiry_out - donation->prepared_at_minutes) {
      return CANDIDATE_RULE_INVALID;
    }
  } else {
    *expiry_out =
        donation->prepared_at_minutes +
        (double)rule->maximum_handling_minutes;
  }
  *deadline_out = *expiry_out - safety_buffer;
  if (*deadline_out <= now_minutes) {
    return CANDIDATE_DEADLINE_PASSED;
  }
  return CANDIDATE_FEASIBLE;
}

static int donation_heap_precedes(const DonationHeapItem *left,
                                  const DonationHeapItem *right) {
  if (left->deadline != right->deadline) {
    return left->deadline < right->deadline;
  }
  if (left->donation_id != right->donation_id) {
    return left->donation_id < right->donation_id;
  }
  return left->donation_index < right->donation_index;
}

static void donation_heap_push(DonationHeapItem *heap, int *size,
                               DonationHeapItem item) {
  int index = (*size)++;
  while (index > 0) {
    int parent = (index - 1) / 2;
    if (!donation_heap_precedes(&item, &heap[parent])) {
      break;
    }
    heap[index] = heap[parent];
    index = parent;
  }
  heap[index] = item;
}

static DonationHeapItem donation_heap_pop(DonationHeapItem *heap, int *size) {
  DonationHeapItem result = heap[0];
  DonationHeapItem last = heap[--(*size)];
  int index = 0;
  while (index * 2 + 1 < *size) {
    int child = index * 2 + 1;
    if (child + 1 < *size &&
        donation_heap_precedes(&heap[child + 1], &heap[child])) {
      child++;
    }
    if (!donation_heap_precedes(&heap[child], &last)) {
      break;
    }
    heap[index] = heap[child];
    index = child;
  }
  if (*size > 0) {
    heap[index] = last;
  }
  return result;
}

static int route_heap_precedes(const RouteHeapItem *left,
                               const RouteHeapItem *right) {
  if (left->distance != right->distance) {
    return left->distance < right->distance;
  }
  return left->vertex < right->vertex;
}

static void route_heap_swap(int *heap, int *positions, int left, int right) {
  int vertex = heap[left];
  heap[left] = heap[right];
  heap[right] = vertex;
  positions[heap[left]] = left;
  positions[heap[right]] = right;
}

static void route_heap_sift_up(int *heap, int *positions, double *distances,
                               int index) {
  while (index > 0) {
    int parent = (index - 1) / 2;
    RouteHeapItem child_item = {heap[index], distances[heap[index]]};
    RouteHeapItem parent_item = {heap[parent], distances[heap[parent]]};
    if (!route_heap_precedes(&child_item, &parent_item)) {
      break;
    }
    route_heap_swap(heap, positions, index, parent);
    index = parent;
  }
}

static void route_heap_sift_down(int *heap, int *positions, double *distances,
                                 int size, int index) {
  while (index * 2 + 1 < size) {
    int child = index * 2 + 1;
    if (child + 1 < size) {
      RouteHeapItem left = {heap[child], distances[heap[child]]};
      RouteHeapItem right = {heap[child + 1], distances[heap[child + 1]]};
      if (route_heap_precedes(&right, &left)) {
        child++;
      }
    }
    RouteHeapItem child_item = {heap[child], distances[heap[child]]};
    RouteHeapItem current_item = {heap[index], distances[heap[index]]};
    if (!route_heap_precedes(&child_item, &current_item)) {
      break;
    }
    route_heap_swap(heap, positions, index, child);
    index = child;
  }
}

static int dijkstra(RoadNode **graph, int vertex_count, int source,
                    double *distances, double *distances_km,
                    int *predecessors) {
  if (source < 0 || source >= vertex_count) {
    return 0;
  }

  int *heap = (int *)malloc((size_t)vertex_count * sizeof(int));
  int *positions = (int *)malloc((size_t)vertex_count * sizeof(int));
  unsigned char *visited =
      (unsigned char *)calloc((size_t)vertex_count, sizeof(unsigned char));
  if (!heap || !positions || !visited) {
    free(heap);
    free(positions);
    free(visited);
    return 0;
  }

  int size = 0;
  for (int i = 0; i < vertex_count; i++) {
    distances[i] = INF_DISTANCE;
    if (distances_km) {
      distances_km[i] = INF_DISTANCE;
    }
    if (predecessors) {
      predecessors[i] = -1;
    }
    positions[i] = -1;
  }
  distances[source] = 0;
  if (distances_km) {
    distances_km[source] = 0;
  }
  heap[size] = source;
  positions[source] = size++;

  while (size > 0) {
    int vertex = heap[0];
    positions[vertex] = -1;
    size--;
    if (size > 0) {
      heap[0] = heap[size];
      positions[heap[0]] = 0;
      route_heap_sift_down(heap, positions, distances, size, 0);
    }
    if (visited[vertex]) {
      continue;
    }
    visited[vertex] = 1;

    for (RoadNode *edge = graph[vertex]; edge; edge = edge->next) {
      if (visited[edge->destination]) {
        continue;
      }
      double alternate =
          distances[vertex] + (double)edge->travel_minutes;
      if (alternate < distances[edge->destination]) {
        distances[edge->destination] = alternate;
        if (distances_km) {
          distances_km[edge->destination] =
              distances_km[vertex] + edge->distance_km;
        }
        if (predecessors) {
          predecessors[edge->destination] = vertex;
        }
        int position = positions[edge->destination];
        if (position < 0) {
          heap[size] = edge->destination;
          positions[edge->destination] = size;
          route_heap_sift_up(heap, positions, distances, size++);
        } else {
          route_heap_sift_up(heap, positions, distances, position);
        }
      }
    }
  }

  free(heap);
  free(positions);
  free(visited);
  return 1;
}

static void destroy_graph(RoadNode **graph, int vertex_count) {
  if (!graph) {
    return;
  }
  for (int i = 0; i < vertex_count; i++) {
    RoadNode *edge = graph[i];
    while (edge) {
      RoadNode *next = edge->next;
      free(edge);
      edge = next;
    }
  }
  free(graph);
}

static RoadNode *create_road_node(int destination, int travel_minutes,
                                  double distance_km, RoadNode *next) {
  RoadNode *edge = (RoadNode *)malloc(sizeof(RoadNode));
  if (!edge) {
    return NULL;
  }
  edge->destination = destination;
  edge->travel_minutes = travel_minutes;
  edge->distance_km = distance_km;
  edge->next = next;
  return edge;
}

static int build_graph(const RoadInput *roads, int road_count,
                       int vertex_count, RoadNode ***graph_out) {
  if (!graph_out || vertex_count <= 0 || vertex_count > MAX_VERTICES ||
      road_count < 0 || (road_count && !roads)) {
    return -1;
  }
  RoadNode **graph =
      (RoadNode **)calloc((size_t)vertex_count, sizeof(RoadNode *));
  if (!graph) {
    return -2;
  }
  for (int i = 0; i < road_count; i++) {
    if (roads[i].from < 0 || roads[i].from >= vertex_count ||
        roads[i].to < 0 || roads[i].to >= vertex_count ||
        roads[i].travel_minutes < 0 || !isfinite(roads[i].distance_km) ||
        roads[i].distance_km < 0) {
      destroy_graph(graph, vertex_count);
      return -1;
    }
    RoadNode *forward =
        create_road_node(roads[i].to, roads[i].travel_minutes,
                         roads[i].distance_km, graph[roads[i].from]);
    RoadNode *reverse =
        create_road_node(roads[i].from, roads[i].travel_minutes,
                         roads[i].distance_km, graph[roads[i].to]);
    if (!forward || !reverse) {
      free(forward);
      free(reverse);
      destroy_graph(graph, vertex_count);
      return -2;
    }
    graph[roads[i].from] = forward;
    graph[roads[i].to] = reverse;
  }
  *graph_out = graph;
  return 0;
}

int find_shortest_route(const RoadInput *roads, int road_count,
                        int vertex_count, int source, int destination,
                        int *path_nodes, int path_capacity, int *path_count,
                        int *travel_minutes, double *distance_km) {
  if (!path_nodes || path_capacity <= 0 || !path_count || !travel_minutes ||
      !distance_km || source < 0 || source >= vertex_count || destination < 0 ||
      destination >= vertex_count) {
    return -1;
  }
  RoadNode **graph = NULL;
  int build_result =
      build_graph(roads, road_count, vertex_count, &graph);
  if (build_result != 0) {
    return build_result;
  }
  double *distances = (double *)malloc((size_t)vertex_count * sizeof(double));
  double *distances_km =
      (double *)malloc((size_t)vertex_count * sizeof(double));
  int *predecessors = (int *)malloc((size_t)vertex_count * sizeof(int));
  if (!distances || !distances_km || !predecessors) {
    free(distances);
    free(distances_km);
    free(predecessors);
    destroy_graph(graph, vertex_count);
    return -2;
  }
  if (!dijkstra(graph, vertex_count, source, distances, distances_km,
                predecessors)) {
    free(distances);
    free(distances_km);
    free(predecessors);
    destroy_graph(graph, vertex_count);
    return -2;
  }
  if (distances[destination] >= INF_DISTANCE ||
      distances[destination] > (double)2147483647) {
    free(distances);
    free(distances_km);
    free(predecessors);
    destroy_graph(graph, vertex_count);
    *path_count = 0;
    return 0;
  }

  int count = 0;
  for (int node = destination; node != -1; node = predecessors[node]) {
    if (count >= vertex_count || count >= path_capacity) {
      free(distances);
      free(distances_km);
      free(predecessors);
      destroy_graph(graph, vertex_count);
      return -1;
    }
    path_nodes[count++] = node;
    if (node == source) {
      break;
    }
  }
  if (!count || path_nodes[count - 1] != source) {
    free(distances);
    free(distances_km);
    free(predecessors);
    destroy_graph(graph, vertex_count);
    *path_count = 0;
    return 0;
  }
  for (int left = 0, right = count - 1; left < right; left++, right--) {
    int node = path_nodes[left];
    path_nodes[left] = path_nodes[right];
    path_nodes[right] = node;
  }
  *path_count = count;
  *travel_minutes = (int)distances[destination];
  *distance_km = distances_km[destination];
  free(distances);
  free(distances_km);
  free(predecessors);
  destroy_graph(graph, vertex_count);
  return 1;
}

static int arrival_is_during_opening_hours(double arrival_minutes,
                                           int open_minute,
                                           int close_minute) {
  int minute_of_day = (int)fmod(floor(arrival_minutes), 1440.0);
  if (minute_of_day < 0) {
    minute_of_day += 1440;
  }
  if (open_minute == close_minute) {
    return 0;
  }
  if (open_minute < close_minute) {
    return minute_of_day >= open_minute && minute_of_day < close_minute;
  }
  return minute_of_day >= open_minute || minute_of_day < close_minute;
}

static int ngo_was_declined(const DonationInput *donation, int ngo_id) {
  for (int i = 0; i < donation->excluded_count; i++) {
    if (donation->excluded_ngo_ids[i] == ngo_id) {
      return 1;
    }
  }
  return 0;
}

static int candidate_precedes(int left_index, int right_index,
                              const CandidateResult *results,
                              const NGOInput *ngos,
                              const int *remaining_capacity) {
  const CandidateResult *left = &results[left_index];
  const CandidateResult *right = &results[right_index];
  if (left->travel_minutes != right->travel_minutes) {
    return left->travel_minutes < right->travel_minutes;
  }
  if (remaining_capacity[left_index] != remaining_capacity[right_index]) {
    return remaining_capacity[left_index] > remaining_capacity[right_index];
  }
  return ngos[left_index].id < ngos[right_index].id;
}

static void merge_feasible_indexes(int *indexes, int *scratch, int left,
                                   int middle, int right,
                                   const CandidateResult *results,
                                   const NGOInput *ngos,
                                   const int *remaining_capacity) {
  int first = left;
  int second = middle;
  int output = left;
  while (first < middle && second < right) {
    if (candidate_precedes(indexes[first], indexes[second], results, ngos,
                           remaining_capacity)) {
      scratch[output++] = indexes[first++];
    } else {
      scratch[output++] = indexes[second++];
    }
  }
  while (first < middle) {
    scratch[output++] = indexes[first++];
  }
  while (second < right) {
    scratch[output++] = indexes[second++];
  }
  for (int i = left; i < right; i++) {
    indexes[i] = scratch[i];
  }
}

static void sort_feasible_indexes(int *indexes, int *scratch, int count,
                                  const CandidateResult *results,
                                  const NGOInput *ngos,
                                  const int *remaining_capacity) {
  for (int width = 1; width < count;) {
    for (int left = 0; left < count; left += width * 2) {
      int middle = left + width;
      int right = middle + width;
      if (middle > count) middle = count;
      if (right > count) right = count;
      if (middle < right) {
        merge_feasible_indexes(indexes, scratch, left, middle, right, results,
                               ngos, remaining_capacity);
      }
    }
    if (width > count / 2) {
      break;
    }
    width *= 2;
  }
}

int run_matching(const DonationInput *donations, int donation_count,
                 const NGOInput *ngos, int ngo_count,
                 const FoodRuleInput *rules, int rule_count,
                 const RoadInput *roads, int road_count, int vertex_count,
                 double now_minutes, double safety_buffer_minutes,
                 DonationResult *donation_results,
                 CandidateResult *candidate_results) {
  if (donation_count < 0 || ngo_count < 0 || rule_count < 0 ||
      road_count < 0 || vertex_count <= 0 || vertex_count > MAX_VERTICES ||
      !isfinite(now_minutes) || (donation_count && !donations) ||
      (ngo_count && !ngos) || (rule_count && !rules) ||
      (road_count && !roads) || (donation_count && !donation_results) ||
      (donation_count && ngo_count && !candidate_results)) {
    return -1;
  }

  int bucket_count = 0;
  RuleNode **rule_map = create_rule_map(rules, rule_count, &bucket_count);
  if (!rule_map) {
    return -2;
  }

  RoadNode **graph = NULL;
  int graph_result = build_graph(roads, road_count, vertex_count, &graph);
  if (graph_result != 0) {
    destroy_rule_map(rule_map, bucket_count);
    return graph_result == -1 ? -3 : -2;
  }
  int *remaining_capacity =
      (int *)malloc((size_t)(ngo_count ? ngo_count : 1) * sizeof(int));
  int *feasible_indexes =
      (int *)malloc((size_t)(ngo_count ? ngo_count : 1) * sizeof(int));
  int *feasible_scratch =
      (int *)malloc((size_t)(ngo_count ? ngo_count : 1) * sizeof(int));
  double *distances =
      (double *)malloc((size_t)vertex_count * sizeof(double));
  DonationHeapItem *donation_heap = (DonationHeapItem *)malloc(
      (size_t)(donation_count ? donation_count : 1) *
      sizeof(DonationHeapItem));
  if (!remaining_capacity || !feasible_indexes || !feasible_scratch ||
      !distances || !donation_heap) {
    destroy_graph(graph, vertex_count);
    free(remaining_capacity);
    free(feasible_indexes);
    free(feasible_scratch);
    free(distances);
    free(donation_heap);
    destroy_rule_map(rule_map, bucket_count);
    return -2;
  }

  for (int i = 0; i < ngo_count; i++) {
    remaining_capacity[i] = ngos[i].capacity > 0 ? ngos[i].capacity : 0;
    if (ngos[i].location < 0 || ngos[i].location >= vertex_count) {
      remaining_capacity[i] = 0;
    }
  }

  int heap_size = 0;
  for (int i = 0; i < donation_count; i++) {
    DonationInput *donation = (DonationInput *)&donations[i];
    DonationResult *result = &donation_results[i];
    result->donation_id = donation->id;
    result->status = DONATION_NEEDS_REVIEW;
    result->reason = CANDIDATE_RULE_MISSING;
    result->unallocated_quantity =
        donation->quantity > 0 ? donation->quantity : 0;
    result->deadline_at_minutes = 0;
    result->estimated_expiry_at_minutes = 0;

    int matches = 0;
    const FoodRuleInput *rule = find_rule(
        rule_map, bucket_count, donation->food_type,
        donation->storage_condition, &matches);
    double deadline = 0;
    double estimated_expiry = 0;
    int rule_reason = donation_rule_reason(
        donation, rule, matches, now_minutes, safety_buffer_minutes, &deadline,
        &estimated_expiry);
    result->estimated_expiry_at_minutes = estimated_expiry;
    if (rule_reason == CANDIDATE_FEASIBLE && donation->quantity > 0 &&
        donation->location >= 0 && donation->location < vertex_count) {
      result->deadline_at_minutes = deadline;
      DonationHeapItem item = {deadline, i, donation->id};
      donation_heap_push(donation_heap, &heap_size, item);
      result->status = DONATION_UNMATCHED;
      result->reason = CANDIDATE_NO_FEASIBLE_NGO;
    } else {
      result->reason = rule_reason == CANDIDATE_FEASIBLE
                           ? CANDIDATE_RULE_INVALID
                           : rule_reason;
    }

    for (int j = 0; j < ngo_count; j++) {
      CandidateResult *candidate =
          &candidate_results[i * ngo_count + j];
      candidate->donation_id = donation->id;
      candidate->ngo_id = ngos[j].id;
      candidate->reason = result->reason;
      candidate->travel_minutes = -1;
      candidate->allocated_quantity = 0;
    }
  }

  while (heap_size > 0) {
    DonationHeapItem item = donation_heap_pop(donation_heap, &heap_size);
    int donation_index = item.donation_index;
    const DonationInput *donation = &donations[donation_index];
    DonationResult *donation_result = &donation_results[donation_index];
    if (!dijkstra(graph, vertex_count, donation->location, distances, NULL,
                  NULL)) {
      destroy_graph(graph, vertex_count);
      free(remaining_capacity);
      free(feasible_indexes);
      free(feasible_scratch);
      free(distances);
      free(donation_heap);
      destroy_rule_map(rule_map, bucket_count);
      return -2;
    }

    int feasible_count = 0;
    for (int j = 0; j < ngo_count; j++) {
      CandidateResult *candidate =
          &candidate_results[donation_index * ngo_count + j];
      if (ngos[j].location < 0 || ngos[j].location >= vertex_count) {
        candidate->reason = CANDIDATE_NO_ROUTE;
        continue;
      }
      double distance = distances[ngos[j].location];
      if (distance >= INF_DISTANCE || distance > (double)2147483647) {
        candidate->reason = CANDIDATE_NO_ROUTE;
        continue;
      }
      candidate->travel_minutes = (int)distance;
      if (ngo_was_declined(donation, ngos[j].id)) {
        candidate->reason = CANDIDATE_PREVIOUSLY_DECLINED;
      } else if (!ngos[j].is_available) {
        candidate->reason = CANDIDATE_NGO_UNAVAILABLE;
      } else if (item.deadline <= now_minutes + distance) {
        candidate->reason = CANDIDATE_ARRIVAL_TOO_LATE;
      } else if (!arrival_is_during_opening_hours(
                     now_minutes + distance, ngos[j].open_minute,
                     ngos[j].close_minute)) {
        candidate->reason = CANDIDATE_NGO_CLOSED;
      } else if (remaining_capacity[j] <= 0) {
        candidate->reason = CANDIDATE_NO_CAPACITY;
      } else {
        candidate->reason = CANDIDATE_FEASIBLE;
        feasible_indexes[feasible_count++] = j;
      }
    }

    if (feasible_count > 1) {
      sort_feasible_indexes(
          feasible_indexes, feasible_scratch, feasible_count,
          &candidate_results[donation_index * ngo_count], ngos,
          remaining_capacity);
    }

    int remaining_quantity = donation->quantity;
    for (int i = 0; i < feasible_count && remaining_quantity > 0; i++) {
      int ngo_index = feasible_indexes[i];
      int quantity = remaining_quantity < remaining_capacity[ngo_index]
                         ? remaining_quantity
                         : remaining_capacity[ngo_index];
      CandidateResult *candidate =
          &candidate_results[donation_index * ngo_count + ngo_index];
      candidate->allocated_quantity = quantity;
      candidate->reason = CANDIDATE_FEASIBLE;
      remaining_quantity -= quantity;
      remaining_capacity[ngo_index] -= quantity;
    }

    for (int i = 0; i < feasible_count; i++) {
      int ngo_index = feasible_indexes[i];
      CandidateResult *candidate =
          &candidate_results[donation_index * ngo_count + ngo_index];
      if (candidate->allocated_quantity == 0 &&
          remaining_capacity[ngo_index] <= 0) {
        candidate->reason = CANDIDATE_NO_CAPACITY;
      }
    }

    donation_result->unallocated_quantity = remaining_quantity;
    if (remaining_quantity == 0) {
      donation_result->status = DONATION_PROPOSED;
      donation_result->reason = CANDIDATE_FEASIBLE;
    } else if (remaining_quantity < donation->quantity) {
      donation_result->status = DONATION_PARTIALLY_ALLOCATED;
      donation_result->reason = CANDIDATE_NO_FEASIBLE_NGO;
    } else {
      donation_result->status = DONATION_UNMATCHED;
      donation_result->reason = CANDIDATE_NO_FEASIBLE_NGO;
    }
  }

  destroy_graph(graph, vertex_count);
  free(remaining_capacity);
  free(feasible_indexes);
  free(feasible_scratch);
  free(distances);
  free(donation_heap);
  destroy_rule_map(rule_map, bucket_count);
  return 0;
}

#ifdef FOOD_RESCUE_TEST
#include <assert.h>
#include <stdio.h>

static FoodRuleInput test_rule(char *food_type, char *storage_condition,
                               int handling_minutes, int is_heuristic) {
  static char handling[] = "Test-only rule; not safety guidance";
  static char source[] = "test-fixture";
  static char version[] = "test";
  static char reviewer[] = "unit test";
  FoodRuleInput rule = {food_type, storage_condition, handling, source,
                        version,   reviewer,           -50,      100,
                        1,         0,                   10000,    handling_minutes,
                        is_heuristic ? 2 : 1};
  return rule;
}

static void assert_donation_heap_order(const DonationHeapItem *heap, int size) {
  for (int child = 1; child < size; child++) {
    int parent = (child - 1) / 2;
    assert(!donation_heap_precedes(&heap[child], &heap[parent]));
  }
}

static void test_food_windows(void) {
  double expiry = 0;
  double safe_hours = 0;
  double remaining = 0;
  int urgency = -1;
  int category = -1;
  double now = 1000000.0;
  assert(estimate_food_window("Cooked Rice / Biryani", "room", now, 25, now,
                              &expiry, &safe_hours, &remaining, &urgency,
                              &category) == 0);
  assert(category == FOOD_RICE_GRAINS);
  assert(safe_hours == 5);
  assert(expiry == now + 5 * 3600000.0);
  assert(urgency == URGENCY_MODERATE);

  assert(estimate_food_window("custom food", "fridge", now, NAN, now, &expiry,
                              &safe_hours, &remaining, &urgency,
                              &category) == 0);
  assert(category == FOOD_RICE_GRAINS);
  assert(safe_hours == 24);
  assert(estimate_food_window("rice", "room", now, 30, now, &expiry,
                              &safe_hours, &remaining, &urgency,
                              &category) == 0);
  assert(fabs(safe_hours - 5.0 * 0.65) < 1e-9);
  assert(estimate_food_window("curries", "freezer", now, NAN, now, &expiry,
                              &safe_hours, &remaining, &urgency,
                              &category) == 0);
  assert(category == FOOD_CURRIES_DAL);
  assert(safe_hours == 168);
  assert(estimate_food_window("rice", "room", now - 4 * 3600000.0, 25, now,
                              &expiry, &safe_hours, &remaining, &urgency,
                              &category) == 0);
  assert(urgency == URGENCY_CRITICAL);
  assert(estimate_food_window("rice", "unknown", now, 25, now, &expiry,
                              &safe_hours, &remaining, &urgency,
                              &category) == -1);
}

static void test_donation_heap(void) {
  DonationHeapItem heap[8];
  int size = 0;
  DonationHeapItem items[] = {
      {40, 0, 40}, {10, 1, 10}, {20, 2, 20}, {10, 3, 5}, {10, 4, 10}};
  for (int i = 0; i < 5; i++) {
    donation_heap_push(heap, &size, items[i]);
    assert_donation_heap_order(heap, size);
  }
  DonationHeapItem expected[] = {
      {10, 3, 5}, {10, 1, 10}, {10, 4, 10}, {20, 2, 20}, {40, 0, 40}};
  for (int i = 0; i < 5; i++) {
    DonationHeapItem popped = donation_heap_pop(heap, &size);
    assert(popped.deadline == expected[i].deadline);
    assert(popped.donation_id == expected[i].donation_id);
    assert_donation_heap_order(heap, size);
  }
  assert(size == 0);
}

static void test_hash_map_collisions(void) {
  const char *categories[] = {"rice",   "biriyani", "cooked meals", "curries",
                              "kachori", "snacks",   "bakery",       "dairy",
                              "sweets",  "packaged"};
  char first[32] = "";
  char second[32] = "";
  const int bucket_count = 21;
  for (int left = 0; left < 10 && !second[0]; left++) {
    for (int right = left + 1; right < 10; right++) {
      if (hash_rule_key(categories[left], "ambient") % bucket_count ==
          hash_rule_key(categories[right], "ambient") % bucket_count) {
        strcpy(first, categories[left]);
        strcpy(second, categories[right]);
        break;
      }
    }
  }
  assert(first[0] && second[0]);
  FoodRuleInput rules[] = {test_rule(first, "ambient", 90, 0),
                           test_rule(second, "ambient", 90, 0)};
  int actual_bucket_count = 0;
  RuleNode **map = create_rule_map(rules, 2, &actual_bucket_count);
  assert(map && actual_bucket_count == bucket_count);
  int matches = 0;
  assert(find_rule(map, actual_bucket_count, first, "ambient", &matches) ==
         &rules[0]);
  assert(matches == 1);
  assert(find_rule(map, actual_bucket_count, second, "ambient", &matches) ==
         &rules[1]);
  assert(matches == 1);
  destroy_rule_map(map, actual_bucket_count);
}

static void test_c_routes(void) {
  RoadInput roads[] = {{0, 1, 7, 0.7}, {1, 2, 8, 0.8},
                       {0, 2, 20, 2.0}, {3, 4, 2, 0.2}};
  int path[5];
  int path_count = 0;
  int travel_minutes = 0;
  double distance_km = 0;
  assert(find_shortest_route(roads, 4, 5, 0, 2, path, 5, &path_count,
                             &travel_minutes, &distance_km) == 1);
  assert(path_count == 3);
  assert(path[0] == 0 && path[1] == 1 && path[2] == 2);
  assert(travel_minutes == 15);
  assert(fabs(distance_km - 1.5) < 1e-9);
  assert(find_shortest_route(roads, 4, 5, 0, 4, path, 5, &path_count,
                             &travel_minutes, &distance_km) == 0);
  roads[0].travel_minutes = -1;
  assert(find_shortest_route(roads, 4, 5, 0, 2, path, 5, &path_count,
                             &travel_minutes, &distance_km) == -1);
}

static void test_sort_and_split_tie_breakers(void) {
  char food[] = "meal";
  char storage[] = "ambient";
  char state[] = "room";
  char category[] = "rice_grains";
  FoodRuleInput rule = test_rule(food, storage, 1000, 0);
  DonationInput donation = {1, 8, 0, 1, 100, 25, food, storage, NULL, 0,
                            state, category};
  NGOInput ngos[] = {{20, 1, 5, 0, 1440, 1},
                     {9, 1, 7, 0, 1440, 1},
                     {3, 1, 7, 0, 1440, 1}};
  RoadInput roads[] = {{0, 1, 5, 0.4}};
  DonationResult result;
  CandidateResult candidates[3];
  assert(run_matching(&donation, 1, ngos, 3, &rule, 1, roads, 1, 2, 200, 0,
                      &result, candidates) == 0);
  assert(result.status == DONATION_PROPOSED);
  assert(candidates[0].allocated_quantity == 0);
  assert(candidates[1].allocated_quantity == 1);
  assert(candidates[2].allocated_quantity == 7);
  assert(result.unallocated_quantity == 0);
}

static void test_deadline_and_opening_boundaries(void) {
  char food[] = "meal";
  char storage[] = "ambient";
  char state[] = "room";
  char category[] = "rice_grains";
  FoodRuleInput rule = test_rule(food, storage, 100, 0);
  DonationInput donation = {1, 1, 0, 1, 1000, 25, food, storage, NULL, 0,
                            state, category};
  NGOInput ngo = {1, 1, 10, 0, 1440, 1};
  RoadInput road = {0, 1, 89, 0.8};
  DonationResult result;
  CandidateResult candidate;
  assert(run_matching(&donation, 1, &ngo, 1, &rule, 1, &road, 1, 2, 1000,
                      10, &result, &candidate) == 0);
  assert(result.deadline_at_minutes == 1090);
  assert(result.estimated_expiry_at_minutes == 1100);
  assert(candidate.reason == CANDIDATE_FEASIBLE);
  road.travel_minutes = 90;
  assert(run_matching(&donation, 1, &ngo, 1, &rule, 1, &road, 1, 2, 1000,
                      10, &result, &candidate) == 0);
  assert(candidate.reason == CANDIDATE_ARRIVAL_TOO_LATE);

  road.travel_minutes = 10;
  ngo.open_minute = 0;
  ngo.close_minute = 1010;
  assert(run_matching(&donation, 1, &ngo, 1, &rule, 1, &road, 1, 2, 1000,
                      0, &result, &candidate) == 0);
  assert(candidate.reason == CANDIDATE_NGO_CLOSED);
  ngo.open_minute = 1010;
  ngo.close_minute = 1100;
  assert(run_matching(&donation, 1, &ngo, 1, &rule, 1, &road, 1, 2, 1000,
                      0, &result, &candidate) == 0);
  assert(candidate.reason == CANDIDATE_FEASIBLE);

  donation.prepared_at_minutes = 1435;
  ngo.open_minute = 1380;
  ngo.close_minute = 60;
  road.travel_minutes = 25;
  assert(run_matching(&donation, 1, &ngo, 1, &rule, 1, &road, 1, 2, 1435,
                      0, &result, &candidate) == 0);
  assert(candidate.reason == CANDIDATE_FEASIBLE);
  road.travel_minutes = 65;
  assert(run_matching(&donation, 1, &ngo, 1, &rule, 1, &road, 1, 2, 1435,
                      0, &result, &candidate) == 0);
  assert(candidate.reason == CANDIDATE_NGO_CLOSED);
}

static void test_heuristic_deadline_in_matching(void) {
  char food[] = "rice";
  char storage[] = "ambient";
  char state[] = "room";
  char category[] = "rice_grains";
  FoodRuleInput rule = test_rule(food, storage, 0, 1);
  DonationInput donation = {1, 1, 0, 1, 100, 25, food, storage, NULL, 0,
                            state, category};
  NGOInput ngo = {1, 1, 2, 0, 1440, 1};
  RoadInput road = {0, 1, 5, 0.5};
  DonationResult result;
  CandidateResult candidate;
  assert(run_matching(&donation, 1, &ngo, 1, &rule, 1, &road, 1, 2, 100, 10,
                      &result, &candidate) == 0);
  assert(result.estimated_expiry_at_minutes == 400);
  assert(result.deadline_at_minutes == 390);
  assert(candidate.reason == CANDIDATE_FEASIBLE);
}

static void test_matching_rejection_and_validation(void) {
  char food[] = "meal";
  char storage[] = "ambient";
  char state[] = "room";
  char category[] = "rice_grains";
  FoodRuleInput rule = test_rule(food, storage, 1000, 0);
  DonationInput donation = {1, 10, 0, 1, 100, 25, food, storage, NULL, 0,
                            state, category};
  NGOInput ngos[] = {{1, 1, 5, 0, 1440, 1},
                     {2, 2, 5, 0, 1440, 1}};
  RoadInput roads[] = {{0, 1, 5, 0.5}, {0, 2, 8, 0.8}};
  DonationResult result;
  CandidateResult candidates[2];
  assert(run_matching(&donation, 1, ngos, 2, &rule, 1, roads, 2, 3, 200, 0,
                      &result, candidates) == 0);
  assert(result.status == DONATION_PROPOSED);
  assert(candidates[0].allocated_quantity == 5);
  assert(candidates[1].allocated_quantity == 5);
  int declined[] = {1};
  donation.excluded_ngo_ids = declined;
  donation.excluded_count = 1;
  assert(run_matching(&donation, 1, ngos, 2, &rule, 1, roads, 2, 3, 200, 0,
                      &result, candidates) == 0);
  assert(candidates[0].reason == CANDIDATE_PREVIOUSLY_DECLINED);
  assert(result.status == DONATION_PARTIALLY_ALLOCATED);
  assert(result.unallocated_quantity == 5);
  assert(candidates[1].allocated_quantity == 5);
  assert(run_matching(&donation, 1, NULL, 0, &rule, 1, NULL, 0, 1, 200, 0,
                      &result, NULL) == 0);
  assert(result.status == DONATION_UNMATCHED);
  assert(result.unallocated_quantity == 10);
  assert(run_matching(NULL, 1, ngos, 2, &rule, 1, roads, 2, 3, 200, 0,
                      &result, candidates) == -1);
  roads[0].from = 9;
  assert(run_matching(&donation, 1, ngos, 2, &rule, 1, roads, 2, 3, 200, 0,
                      &result, candidates) == -3);
}

int main(void) {
  test_food_windows();
  test_donation_heap();
  test_hash_map_collisions();
  test_c_routes();
  test_sort_and_split_tie_breakers();
  test_deadline_and_opening_boundaries();
  test_heuristic_deadline_in_matching();
  test_matching_rejection_and_validation();
  return 0;
}
#endif
