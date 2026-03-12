# Owners Management - Baseline Technical PRD

<!-- ======================================================================
     DOCUMENT METADATA - DO NOT DELETE OR MODIFY THIS SECTION
     This section must be preserved by all AI agents during updates.
     ====================================================================== -->

| Field             | Value                                       |
| ----------------- | ------------------------------------------- |
| **Created**       | January 10, 2026                            |
| **Version**       | 1.0 - Initial                               |
| **Version Notes** | Baseline documentation of owners management |

<!-- END DOCUMENT METADATA ================================================ -->

---

## Overview

This document describes the existing pet owner management system in the Spring PetClinic ReactJS application. The system allows users to create, view, edit, search, and delete pet owners. Owners are the primary entities that have associated pets and visits.

---

## Business Requirements

### Owner Management

- Users can search for owners by last name
- Users can view a list of all owners
- Users can view detailed information for a single owner
- Users can create new owner records
- Users can edit existing owner information
- Administrators can delete owner records

### Owner Data

- Each owner has personal information: first name, last name
- Each owner has contact information: address, city, telephone
- Each owner can have multiple pets associated with them
- Owners are displayed with their pets in listings

---

## Technical Requirements

### Database Schema

**Note**: This application does not use a database migration framework (no Flyway or Liquibase). Schema changes are managed via plain SQL scripts (`initDB.sql`, `populateDB.sql`) that execute on application startup.

#### Owners Table

```sql
CREATE TABLE owners (
  id         INTEGER IDENTITY PRIMARY KEY,
  first_name VARCHAR(30),
  last_name  VARCHAR_IGNORECASE(30),
  address    VARCHAR(255),
  city       VARCHAR(80),
  telephone  VARCHAR(20)
);

CREATE INDEX owners_last_name ON owners (last_name);
```

| Column       | Type                   | Constraints           | Description                          |
| ------------ | ---------------------- | --------------------- | ------------------------------------ |
| `id`         | INTEGER                | PRIMARY KEY, IDENTITY | Auto-generated owner ID              |
| `first_name` | VARCHAR(30)            |                       | Owner's first name                   |
| `last_name`  | VARCHAR_IGNORECASE(30) |                       | Owner's last name (case-insensitive) |
| `address`    | VARCHAR(255)           |                       | Street address                       |
| `city`       | VARCHAR(80)            |                       | City name                            |
| `telephone`  | VARCHAR(20)            |                       | Phone number                         |

**Indexes**:

- `owners_last_name` - Optimizes last name searches

#### Entity Relationships

```
owners (1) ─────< (N) pets ─────< (N) visits
           owner_id        pet_id
```

Owners have a one-to-many relationship with pets. When an owner is deleted, cascading deletes will remove associated pets and their visits.

#### Seed Data

```sql
INSERT INTO owners VALUES (1, 'George', 'Franklin', '110 W. Liberty St.', 'Madison', '6085551023');
INSERT INTO owners VALUES (2, 'Betty', 'Davis', '638 Cardinal Ave.', 'Sun Prairie', '6085551749');
INSERT INTO owners VALUES (3, 'Eduardo', 'Rodriquez', '2693 Commerce St.', 'McFarland', '6085558763');
INSERT INTO owners VALUES (4, 'Harold', 'Davis', '563 Friendly St.', 'Windsor', '6085553198');
INSERT INTO owners VALUES (5, 'Peter', 'McTavish', '2387 S. Fair Way', 'Madison', '6085552765');
INSERT INTO owners VALUES (6, 'Jean', 'Coleman', '105 N. Lake St.', 'Monona', '6085552654');
INSERT INTO owners VALUES (7, 'Jeff', 'Black', '1450 Oak Blvd.', 'Monona', '6085555387');
INSERT INTO owners VALUES (8, 'Maria', 'Escobito', '345 Maple St.', 'Madison', '6085557683');
INSERT INTO owners VALUES (9, 'David', 'Schroeder', '2749 Blackhawk Trail', 'Madison', '6085559435');
INSERT INTO owners VALUES (10, 'Carlos', 'Estaban', '2335 Independence La.', 'Waunakee', '6085555487');
```

The application is seeded with 10 sample owners.

---

### Entity Layer (JPA)

#### Entity Hierarchy

```
BaseEntity (id: Integer)
    └── Person (firstName, lastName)
            └── Owner (address, city, telephone, pets)
```

#### BaseEntity

**File**: `src/main/java/org/springframework/samples/petclinic/model/BaseEntity.java`

```java
@MappedSuperclass
public class BaseEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    protected Integer id;

    public boolean isNew() {
        return this.id == null;
    }
}
```

#### Person

**File**: `src/main/java/org/springframework/samples/petclinic/model/Person.java`

```java
@MappedSuperclass
public class Person extends BaseEntity {

    @Column(name = "first_name")
    @NotEmpty
    protected String firstName;

    @Column(name = "last_name")
    @NotEmpty
    protected String lastName;
}
```

#### Owner Entity

**File**: `src/main/java/org/springframework/samples/petclinic/model/Owner.java`

```java
@Entity
@Table(name = "owners")
public class Owner extends Person {

    @Column(name = "address")
    @NotEmpty
    private String address;

    @Column(name = "city")
    @NotEmpty
    private String city;

    @Column(name = "telephone")
    @NotEmpty
    @Digits(fraction = 0, integer = 10)
    private String telephone;

    @OneToMany(cascade = CascadeType.ALL, mappedBy = "owner", fetch = FetchType.EAGER)
    private Set<Pet> pets;

    // Helper methods
    public List<Pet> getPets() { ... }       // Returns sorted list
    public void addPet(Pet pet) { ... }      // Adds pet and sets owner
    public Pet getPet(String name) { ... }   // Finds pet by name
}
```

**Validation Annotations**:

- `@NotEmpty` on firstName, lastName, address, city, telephone
- `@Digits(fraction = 0, integer = 10)` on telephone

**Relationships**:

- `@OneToMany` with `pets` - Eager fetch, cascade all operations

---

### Repository Layer

#### OwnerRepository Interface

**File**: `src/main/java/org/springframework/samples/petclinic/repository/OwnerRepository.java`

```java
public interface OwnerRepository {

    Collection<Owner> findByLastName(String lastName) throws DataAccessException;

    Owner findById(int id) throws DataAccessException;

    void save(Owner owner) throws DataAccessException;

    Collection<Owner> findAll() throws DataAccessException;

    void delete(Owner owner) throws DataAccessException;
}
```

| Method           | Description                       |
| ---------------- | --------------------------------- |
| `findByLastName` | Search owners by last name prefix |
| `findById`       | Get single owner with pets        |
| `save`           | Insert or update owner            |
| `findAll`        | Get all owners                    |
| `delete`         | Remove owner (cascades to pets)   |

#### Spring Data JPA Implementation

**File**: `src/main/java/org/springframework/samples/petclinic/repository/springdatajpa/SpringDataOwnerRepository.java`

```java
@Profile("spring-data-jpa")
public interface SpringDataOwnerRepository extends OwnerRepository, Repository<Owner, Integer> {

    @Override
    @Query("SELECT DISTINCT owner FROM Owner owner left join fetch owner.pets WHERE owner.lastName LIKE :lastName%")
    Collection<Owner> findByLastName(@Param("lastName") String lastName);

    @Override
    @Query("SELECT owner FROM Owner owner left join fetch owner.pets WHERE owner.id =:id")
    Owner findById(@Param("id") int id);
}
```

**Custom Queries**:

- `findByLastName` - Uses LIKE with prefix matching, fetches pets eagerly
- `findById` - Fetches pets eagerly to avoid N+1 queries

---

### Service Layer

Owners are managed through the `ClinicService` facade (not a dedicated OwnerService).

**File**: `src/main/java/org/springframework/samples/petclinic/service/ClinicService.java`

```java
public interface ClinicService {
    Owner findOwnerById(int id) throws DataAccessException;
    Collection<Owner> findAllOwners() throws DataAccessException;
    void saveOwner(Owner owner) throws DataAccessException;
    void deleteOwner(Owner owner) throws DataAccessException;
    Collection<Owner> findOwnerByLastName(String lastName) throws DataAccessException;
}
```

**File**: `src/main/java/org/springframework/samples/petclinic/service/ClinicServiceImpl.java`

```java
@Service
public class ClinicServiceImpl implements ClinicService {

    private OwnerRepository ownerRepository;

    @Override
    @Transactional(readOnly = true)
    public Owner findOwnerById(int id) throws DataAccessException {
        return ownerRepository.findById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public Collection<Owner> findOwnerByLastName(String lastName) throws DataAccessException {
        return ownerRepository.findByLastName(lastName);
    }

    @Override
    @Transactional
    public void saveOwner(Owner owner) throws DataAccessException {
        ownerRepository.save(owner);
    }

    @Override
    @Transactional
    public void deleteOwner(Owner owner) throws DataAccessException {
        ownerRepository.delete(owner);
    }

    @Override
    @Transactional(readOnly = true)
    public Collection<Owner> findAllOwners() throws DataAccessException {
        return ownerRepository.findAll();
    }
}
```

**Transaction Management**:

- Read operations use `@Transactional(readOnly = true)`
- Write operations use `@Transactional`

---

### API Endpoints

**Base URL**: `http://localhost:9966/petclinic/api`

**Authorization**: All owner endpoints require `ROLE_OWNER_ADMIN` when security is enabled.

#### GET /api/owners

Lists all owners or searches by last name.

**Query Parameters**:

| Parameter  | Type   | Required | Description                |
| ---------- | ------ | -------- | -------------------------- |
| `lastName` | string | No       | Filter by last name prefix |

**Response**:

- **200 OK**: Array of owners

```json
[
  {
    "id": 1,
    "firstName": "George",
    "lastName": "Franklin",
    "address": "110 W. Liberty St.",
    "city": "Madison",
    "telephone": "6085551023",
    "pets": [
      {
        "id": 1,
        "name": "Leo",
        "birthDate": "2010-09-07",
        "type": { "id": 1, "name": "cat" },
        "visits": []
      }
    ]
  }
]
```

- **404 Not Found**: No owners match criteria

#### GET /api/owners/{ownerId}

Retrieves a single owner by ID.

**Path Parameters**:

| Parameter | Type    | Description |
| --------- | ------- | ----------- |
| `ownerId` | integer | Owner's ID  |

**Response**:

- **200 OK**: Owner object with pets
- **404 Not Found**: Owner does not exist

#### POST /api/owners

Creates a new owner.

**Request Body**:

```json
{
  "firstName": "John",
  "lastName": "Doe",
  "address": "123 Main St.",
  "city": "Springfield",
  "telephone": "5551234567"
}
```

**Response**:

- **201 Created**: Created owner object with generated ID
- **400 Bad Request**: Validation errors

#### PUT /api/owners/{ownerId}

Updates an existing owner.

**Request Body**:

```json
{
  "firstName": "John",
  "lastName": "Doe",
  "address": "456 Oak Ave.",
  "city": "Springfield",
  "telephone": "5559876543"
}
```

**Response**:

- **204 No Content**: Update successful
- **404 Not Found**: Owner does not exist
- **400 Bad Request**: Validation errors

#### DELETE /api/owners/{ownerId}

Deletes an owner and all associated pets/visits.

**Response**:

- **204 No Content**: Delete successful
- **404 Not Found**: Owner does not exist

#### POST /api/owners/{ownerId}/pets

Adds a new pet to an owner. (Documented in Pets PRD)

#### POST /api/owners/{ownerId}/pets/{petId}/visits

Adds a new visit record. (Documented in Visits PRD)

---

### Controller Implementation

**File**: `src/main/java/org/springframework/samples/petclinic/rest/controller/OwnerRestController.java`

```java
@RestController
@CrossOrigin(exposedHeaders = "errors, content-type")
@RequestMapping("/api")
public class OwnerRestController implements OwnersApi {

    private final ClinicService clinicService;
    private final OwnerMapper ownerMapper;
    private final PetMapper petMapper;
    private final VisitMapper visitMapper;

    @PreAuthorize("hasRole(@roles.OWNER_ADMIN)")
    @Override
    public ResponseEntity<List<OwnerDto>> listOwners(String lastName) {
        Collection<Owner> owners;
        if (lastName != null) {
            owners = this.clinicService.findOwnerByLastName(lastName);
        } else {
            owners = this.clinicService.findAllOwners();
        }
        if (owners.isEmpty()) {
            return new ResponseEntity<>(HttpStatus.NOT_FOUND);
        }
        return new ResponseEntity<>(ownerMapper.toOwnerDtoCollection(owners), HttpStatus.OK);
    }

    @PreAuthorize("hasRole(@roles.OWNER_ADMIN)")
    @Override
    public ResponseEntity<OwnerDto> getOwner(Integer ownerId) { ... }

    @PreAuthorize("hasRole(@roles.OWNER_ADMIN)")
    @Override
    public ResponseEntity<OwnerDto> addOwner(OwnerFieldsDto ownerFieldsDto) { ... }

    @PreAuthorize("hasRole(@roles.OWNER_ADMIN)")
    @Override
    public ResponseEntity<OwnerDto> updateOwner(Integer ownerId, OwnerFieldsDto ownerFieldsDto) { ... }

    @PreAuthorize("hasRole(@roles.OWNER_ADMIN)")
    @Transactional
    @Override
    public ResponseEntity<OwnerDto> deleteOwner(Integer ownerId) { ... }
}
```

---

### DTO Mapping

**File**: `src/main/java/org/springframework/samples/petclinic/mapper/OwnerMapper.java`

```java
@Mapper(uses = PetMapper.class)
public interface OwnerMapper {
    OwnerDto toOwnerDto(Owner owner);
    Owner toOwner(OwnerDto ownerDto);
    Owner toOwner(OwnerFieldsDto ownerDto);
    List<OwnerDto> toOwnerDtoCollection(Collection<Owner> ownerCollection);
    Collection<Owner> toOwners(Collection<OwnerDto> ownerDtos);
}
```

**Note**: Uses `PetMapper` for nested pet mapping.

---

### User Interface

#### Frontend Routes

| Route                   | Component      | Description            |
| ----------------------- | -------------- | ---------------------- |
| `/owners/list`          | FindOwnersPage | Search and list owners |
| `/owners/new`           | NewOwnerPage   | Create new owner form  |
| `/owners/:ownerId`      | OwnersPage     | View owner details     |
| `/owners/:ownerId/edit` | EditOwnerPage  | Edit owner form        |

#### Components

**Location**: `client/src/components/owners/`

| Component          | File                 | Purpose                         |
| ------------------ | -------------------- | ------------------------------- |
| `FindOwnersPage`   | FindOwnersPage.tsx   | Search form and results display |
| `OwnersPage`       | OwnersPage.tsx       | Single owner detail view        |
| `NewOwnerPage`     | NewOwnerPage.tsx     | Wrapper for create form         |
| `EditOwnerPage`    | EditOwnerPage.tsx    | Wrapper for edit form           |
| `OwnerEditor`      | OwnerEditor.tsx      | Shared form component           |
| `OwnersTable`      | OwnersTable.tsx      | Table display of owner list     |
| `OwnerInformation` | OwnerInformation.tsx | Owner detail display            |
| `PetsTable`        | PetsTable.tsx        | Table of owner's pets           |

#### TypeScript Interface

**File**: `client/src/types/index.ts`

```typescript
export interface IOwner extends IPerson {
  address: string;
  city: string;
  telephone: string;
  pets: IPet[];
}

interface IPerson extends IBaseEntity {
  firstName: string;
  lastName: string;
}

interface IBaseEntity {
  id: number;
  isNew: boolean;
}
```

#### Form Validation

**File**: `client/src/components/owners/OwnerEditor.tsx`

| Field     | Validation | Error Message     |
| --------- | ---------- | ----------------- |
| firstName | NotEmpty   | Field is required |
| lastName  | NotEmpty   | Field is required |
| address   | NotEmpty   | Field is required |
| city      | NotEmpty   | Field is required |
| telephone | Digits(10) | Must be 10 digits |

#### API Calls

| Action        | Method | Endpoint                |
| ------------- | ------ | ----------------------- |
| Search owners | GET    | `/api/owners?lastName=` |
| Get owner     | GET    | `/api/owner/{id}`       |
| Create owner  | POST   | `/api/owners`           |
| Update owner  | PUT    | `/api/owners/{id}`      |

**Note**: The frontend uses `/api/owner/{id}` (singular) for GET, but the backend expects `/api/owners/{id}` (plural). This is a potential bug in `OwnersPage.tsx`.

---

## Implementation Phases

### Phase 1: Database Schema - COMPLETED

**Files**:

- `src/main/resources/db/hsqldb/initDB.sql`
- `src/main/resources/db/hsqldb/populateDB.sql`

### Phase 2: Entity Layer - COMPLETED

**Files**:

- `src/main/java/.../model/BaseEntity.java`
- `src/main/java/.../model/Person.java`
- `src/main/java/.../model/Owner.java`

### Phase 3: Repository Layer - COMPLETED

**Files**:

- `src/main/java/.../repository/OwnerRepository.java`
- `src/main/java/.../repository/springdatajpa/SpringDataOwnerRepository.java`

### Phase 4: Service Layer - COMPLETED

**Files**:

- `src/main/java/.../service/ClinicService.java`
- `src/main/java/.../service/ClinicServiceImpl.java`

### Phase 5: REST API - COMPLETED

**Files**:

- `src/main/java/.../rest/controller/OwnerRestController.java`
- `src/main/java/.../mapper/OwnerMapper.java`

### Phase 6: Frontend - COMPLETED

**Files**:

- `client/src/components/owners/*.tsx` (8 components)
- `client/src/types/index.ts`

---

## Success Criteria

- [x] Owners table exists in database schema
- [x] Owner entity with validation annotations
- [x] Repository with CRUD operations
- [x] Service layer with transaction management
- [x] REST API with all CRUD endpoints
- [x] Role-based authorization on endpoints
- [x] Frontend search functionality
- [x] Frontend owner detail view
- [x] Frontend create owner form
- [x] Frontend edit owner form
- [x] Frontend form validation
- [ ] Delete owner from frontend (no UI button exists)

---

## Troubleshooting Guide

### Owner Search Returns 404

**Problem**: Searching for owners returns 404 even when owners exist

**Cause**: The API returns 404 when no owners match the criteria, not an empty array

**Solution**: This is expected behavior. Frontend handles this by showing no results.

### Owner Detail Page Shows "No Owner loaded"

**Problem**: Navigating to owner detail shows error

**Cause**: Potential URL mismatch - frontend calls `/api/owner/{id}` but backend expects `/api/owners/{id}`

**Solution**: Check `OwnersPage.tsx` line 30 - URL should be `/api/owners/{id}` not `/api/owner/{id}`

**Code Reference**: `client/src/components/owners/OwnersPage.tsx:30`

### Pets Not Showing for Owner

**Problem**: Owner details load but pets array is empty

**Cause**: Pets not being fetched with owner

**Solution**: Verify repository uses `left join fetch owner.pets` in query

---

## Dependencies

### Internal Dependencies

- **Pet Entity** - Owner has one-to-many relationship with pets
- **ClinicService** - Owner operations go through shared service
- **PetMapper** - Used by OwnerMapper for nested pet mapping

### External Dependencies

- Spring Data JPA - Repository implementation
- MapStruct - DTO mapping
- Jakarta Validation - Entity validation

---

## Current Status

**Last Updated**: January 10, 2026
**Current Phase**: Phase 6 - Frontend (Fully Implemented)
**Status**: COMPLETED
**Known Issues**: Potential URL mismatch in OwnersPage.tsx
